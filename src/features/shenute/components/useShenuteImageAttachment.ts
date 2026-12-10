import { useCallback, useEffect, useRef, useState } from "react";

import {
  createInitialShenuteIntakeState,
  reduceShenuteIntakeState,
  type ShenuteImageAttachmentSource,
  type ShenuteIntakeEvent,
  type ShenuteIntakeState,
} from "@/features/shenute/lib/shenuteTurnMachine";

type ShenuteImageAttachmentCopy = {
  cameraAccessFailed: string;
  cameraFrameFailed: string;
  cameraImageFailed: string;
  cameraNotReady: string;
  cameraNotSupported: string;
  cameraStillLoading: string;
};

type UseShenuteImageAttachmentOptions = {
  copy: ShenuteImageAttachmentCopy;
  onAttachmentChange?: () => void;
};

export type { ShenuteImageAttachmentSource };

function stopMediaStreamTracks(stream: MediaStream | null) {
  if (!stream) {
    return;
  }

  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function revokePreviewUrl(url: string | null) {
  if (url) {
    URL.revokeObjectURL(url);
  }
}

export function useShenuteImageAttachment({
  copy,
  onAttachmentChange,
}: UseShenuteImageAttachmentOptions) {
  const [state, setState] = useState<ShenuteIntakeState>(
    createInitialShenuteIntakeState,
  );
  const latestStateRef = useRef<ShenuteIntakeState>(state);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const dispatch = useCallback((event: ShenuteIntakeEvent) => {
    const nextState = reduceShenuteIntakeState(latestStateRef.current, event);
    latestStateRef.current = nextState;
    setState(nextState);
    return nextState;
  }, []);

  const currentAttachment =
    state.phase === "streaming_response" ? null : state.attachment;
  const selectedImage = currentAttachment?.file ?? null;
  const selectedImagePreviewUrl = currentAttachment?.previewUrl ?? null;
  const selectedImageSource = currentAttachment?.source ?? null;
  const cameraOpen =
    state.phase === "camera_live" || state.phase === "camera_capturing";
  const cameraError =
    state.phase === "editing" || state.phase === "camera_live"
      ? state.cameraError
      : null;

  const stopCamera = useCallback(() => {
    stopMediaStreamTracks(cameraStreamRef.current);
    cameraStreamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    dispatch({ type: "CAMERA_CLOSED" });
  }, [dispatch]);

  const clearSelectedImage = useCallback(() => {
    const prev = latestStateRef.current;
    const prevUrl =
      prev.phase === "streaming_response"
        ? null
        : (prev.attachment?.previewUrl ?? null);
    revokePreviewUrl(prevUrl);

    dispatch({ type: "ATTACHMENT_CLEARED" });
    onAttachmentChange?.();

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [dispatch, onAttachmentChange]);

  const setImageAttachment = useCallback(
    (file: File, source: ShenuteImageAttachmentSource) => {
      const prev = latestStateRef.current;
      const prevUrl =
        prev.phase === "streaming_response"
          ? null
          : (prev.attachment?.previewUrl ?? null);
      revokePreviewUrl(prevUrl);

      stopMediaStreamTracks(cameraStreamRef.current);
      cameraStreamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }

      const previewUrl = URL.createObjectURL(file);
      dispatch({
        attachment: {
          file,
          previewUrl,
          source,
        },
        type: "ATTACHMENT_SELECTED",
      });
      onAttachmentChange?.();
    },
    [dispatch, onAttachmentChange],
  );

  const openCamera = useCallback(async () => {
    const previousState = latestStateRef.current;
    if (previousState.phase !== "editing") {
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      const started = dispatch({ type: "CAMERA_OPEN_STARTED" });
      dispatch({
        cameraEpoch: started.cameraEpoch,
        errorMessage: copy.cameraNotSupported,
        type: "CAMERA_OPEN_FAILED",
      });
      return;
    }

    const startedState = dispatch({ type: "CAMERA_OPEN_STARTED" });
    if (startedState.phase !== "camera_opening") {
      return;
    }
    const attemptEpoch = startedState.cameraEpoch;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });

      const current = latestStateRef.current;
      if (
        current.phase !== "camera_opening" ||
        current.cameraEpoch !== attemptEpoch
      ) {
        // Camera was closed, unmounted, or superseded while getUserMedia was pending
        stopMediaStreamTracks(stream);
        return;
      }

      stopMediaStreamTracks(cameraStreamRef.current);
      cameraStreamRef.current = stream;
      dispatch({
        cameraEpoch: attemptEpoch,
        type: "CAMERA_OPEN_SUCCEEDED",
      });
    } catch (cameraOpenError) {
      dispatch({
        cameraEpoch: attemptEpoch,
        errorMessage:
          cameraOpenError instanceof Error
            ? cameraOpenError.message
            : copy.cameraAccessFailed,
        type: "CAMERA_OPEN_FAILED",
      });
    }
  }, [copy.cameraAccessFailed, copy.cameraNotSupported, dispatch]);

  const captureFromCamera = useCallback(async () => {
    const current = latestStateRef.current;
    if (current.phase !== "camera_live") {
      return;
    }

    const activeEpoch = current.cameraEpoch;
    const videoElement = videoRef.current;
    const canvasElement = captureCanvasRef.current;

    if (!videoElement || !canvasElement) {
      dispatch({
        cameraEpoch: activeEpoch,
        errorMessage: copy.cameraNotReady,
        type: "CAMERA_CAPTURE_FAILED",
      });
      return;
    }

    const width = videoElement.videoWidth || 1280;
    const height = videoElement.videoHeight || 720;

    if (width <= 0 || height <= 0) {
      dispatch({
        cameraEpoch: activeEpoch,
        errorMessage: copy.cameraStillLoading,
        type: "CAMERA_CAPTURE_FAILED",
      });
      return;
    }

    dispatch({ type: "CAMERA_CAPTURE_STARTED" });

    canvasElement.width = width;
    canvasElement.height = height;
    const context = canvasElement.getContext("2d");
    if (!context) {
      dispatch({
        cameraEpoch: activeEpoch,
        errorMessage: copy.cameraFrameFailed,
        type: "CAMERA_CAPTURE_FAILED",
      });
      return;
    }

    context.drawImage(videoElement, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvasElement.toBlob(resolve, "image/jpeg", 0.92);
    });

    const afterBlob = latestStateRef.current;
    if (
      afterBlob.phase !== "camera_capturing" ||
      afterBlob.cameraEpoch !== activeEpoch
    ) {
      return;
    }

    if (!blob) {
      dispatch({
        cameraEpoch: activeEpoch,
        errorMessage: copy.cameraImageFailed,
        type: "CAMERA_CAPTURE_FAILED",
      });
      return;
    }

    const timestamp = new Date().toISOString().replace(/[.:]/g, "-");
    const capturedFile = new File([blob], `camera-${timestamp}.jpg`, {
      type: "image/jpeg",
    });
    const prevUrl = afterBlob.attachment?.previewUrl ?? null;
    revokePreviewUrl(prevUrl);

    stopMediaStreamTracks(cameraStreamRef.current);
    cameraStreamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    dispatch({
      attachment: {
        file: capturedFile,
        previewUrl: URL.createObjectURL(capturedFile),
        source: "camera",
      },
      cameraEpoch: activeEpoch,
      type: "CAMERA_CAPTURE_SUCCEEDED",
    });
    onAttachmentChange?.();
  }, [
    copy.cameraFrameFailed,
    copy.cameraImageFailed,
    copy.cameraNotReady,
    copy.cameraStillLoading,
    dispatch,
    onAttachmentChange,
  ]);

  useEffect(() => {
    const stream = cameraStreamRef.current;
    if (!cameraOpen || !stream || !videoRef.current) {
      return;
    }

    videoRef.current.srcObject = stream;
    void videoRef.current.play().catch(() => undefined);
  }, [cameraOpen]);

  useEffect(() => {
    return () => {
      stopMediaStreamTracks(cameraStreamRef.current);
      cameraStreamRef.current = null;
      const latest = latestStateRef.current;
      const latestUrl =
        latest.phase === "streaming_response"
          ? null
          : (latest.attachment?.previewUrl ?? null);
      revokePreviewUrl(latestUrl);
      latestStateRef.current = reduceShenuteIntakeState(latest, {
        type: "WORKSPACE_RESET",
      });
    };
  }, []);

  return {
    cameraError,
    cameraOpen,
    captureCanvasRef,
    captureFromCamera,
    clearSelectedImage,
    fileInputRef,
    openCamera,
    selectedImage,
    selectedImagePreviewUrl,
    selectedImageSource,
    setImageAttachment,
    stopCamera,
    videoRef,
  };
}
