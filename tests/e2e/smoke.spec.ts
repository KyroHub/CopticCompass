import { expect, test } from "@playwright/test";

const DUTCH_LANGUAGE_COOKIE = {
  name: "app-language",
  value: "nl",
  url: "http://127.0.0.1:3100",
};

test("root route redirects to the English homepage", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { level: 1, name: "Coptic Compass" }),
  ).toBeVisible();
});

test("root route honors the Dutch language preference", async ({ page }) => {
  await page.context().addCookies([DUTCH_LANGUAGE_COOKIE]);
  await page.goto("/");

  await expect(page).toHaveURL(/\/nl$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
});

test("English locale renders English navigation", async ({ page }) => {
  await page.goto("/en");

  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page
      .locator("header")
      .getByRole("link", { name: "Publications", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Coptic Compass" }),
  ).toBeVisible();
});

test("Dutch locale renders Dutch navigation", async ({ page }) => {
  await page.goto("/nl");

  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  await expect(
    page
      .locator("header")
      .getByRole("link", { name: "Publicaties", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Coptic Compass" }),
  ).toBeVisible();
});

test("legacy dictionary route redirects to the localized dictionary page", async ({
  page,
}) => {
  await page.goto("/dictionary");

  await expect(page).toHaveURL(/\/en\/dictionary$/);
  await expect(
    page.getByRole("heading", { name: "Coptic Dictionary" }),
  ).toBeVisible();
  await expect(
    page.getByPlaceholder("Coptic, English, Dutch, Greek"),
  ).toBeVisible();
});

test("legacy grammar route redirects to the localized grammar page", async ({
  page,
}) => {
  await page.goto("/grammar");

  await expect(page).toHaveURL(/\/en\/grammar$/);
  await expect(
    page.getByRole("heading", { name: "Coptic Grammar" }),
  ).toBeVisible();
  await expect(page.getByText("Lesson 01")).toBeVisible();
});

test("dashboard redirects unauthenticated visitors to login", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?/);

  const url = new URL(page.url());
  expect(url.pathname).toBe("/login");
  expect(url.searchParams.get("redirect_to")).toBe("/dashboard");
});

test("localized dashboard redirects unauthenticated visitors to login with locale preserved", async ({
  page,
}) => {
  await page.goto("/nl/dashboard");
  await expect(page).toHaveURL(/\/login\?/);

  const url = new URL(page.url());
  expect(url.pathname).toBe("/login");
  expect(url.searchParams.get("redirect_to")).toBe("/nl/dashboard");
});

test("login page honors the Dutch language preference", async ({ page }) => {
  await page.context().addCookies([DUTCH_LANGUAGE_COOKIE]);
  await page.goto("/login");

  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  await expect(
    page.getByRole("heading", { name: "Welkom bij Coptic Compass" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Wachtwoord vergeten?" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Inloggen met Google" }),
  ).toBeVisible();
});

test("forgot-password page honors the Dutch language preference", async ({
  page,
}) => {
  await page.context().addCookies([DUTCH_LANGUAGE_COOKIE]);
  await page.goto("/forgot-password");

  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  await expect(
    page.getByRole("heading", { name: "Wachtwoord opnieuw instellen" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Resetlink verzenden" }),
  ).toBeVisible();
});

test("privacy route honors the Dutch language preference", async ({ page }) => {
  await page.context().addCookies([DUTCH_LANGUAGE_COOKIE]);
  await page.goto("/privacy");

  await expect(page).toHaveURL(/\/nl\/privacy$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  await expect(
    page.getByRole("heading", { name: "Privacybeleid" }),
  ).toBeVisible();
});

test("terms route honors the Dutch language preference", async ({ page }) => {
  await page.context().addCookies([DUTCH_LANGUAGE_COOKIE]);
  await page.goto("/terms");

  await expect(page).toHaveURL(/\/nl\/terms$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  await expect(
    page.getByRole("heading", { name: "Gebruiksvoorwaarden" }),
  ).toBeVisible();
});

test("retired standalone OCR route redirects cleanly to Shenute AI", async ({
  page,
}) => {
  await page.goto("/ocr");
  await expect(page).toHaveURL(/\/shenute$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Shenute AI", exact: true }),
  ).toBeVisible();
});

test("localized OCR route redirects to Shenute AI and honors Dutch language preference", async ({
  page,
}) => {
  await page.context().addCookies([DUTCH_LANGUAGE_COOKIE]);
  await page.goto("/nl/ocr");
  await expect(page).toHaveURL(/\/shenute$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
});

test("grammar API index responds with the published dataset metadata", async ({
  request,
}) => {
  const response = await request.get("/api/v1/grammar");

  expect(response.ok()).toBeTruthy();

  const payload = await response.json();
  expect(payload.name).toBe("Coptic Compass Grammar API");
  expect(payload.apiBasePath).toBe("/api/v1/grammar");
  expect(payload.lessonCounts.published).toBeGreaterThan(0);
});

test("dictionary entry routes emit Vercel-CDN-Cache-Control for all requests and restrict downstream CDN-Cache-Control to full HTML", async ({
  request,
}) => {
  const htmlResponse = await request.get("/en/entry/1");
  expect(htmlResponse.ok()).toBeTruthy();
  expect(htmlResponse.headers()["vercel-cdn-cache-control"]).toBe(
    "public, s-maxage=2592000, stale-while-revalidate=86400",
  );
  expect(htmlResponse.headers()["cdn-cache-control"]).toBe(
    "public, s-maxage=86400, stale-while-revalidate=604800",
  );

  const rscResponse = await request.get("/en/entry/1?_rsc=1", {
    headers: { rsc: "1" },
  });
  expect(rscResponse.headers()["vercel-cdn-cache-control"]).toBe(
    "public, s-maxage=2592000, stale-while-revalidate=86400",
  );
  expect(rscResponse.headers()["cdn-cache-control"]).toBeUndefined();
});
