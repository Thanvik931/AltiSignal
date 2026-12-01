import { expect, Page, test } from "@playwright/test";
import {
  MOCK_CELLS_RESPONSE,
  MOCK_GAP_RESPONSE,
  MOCK_PROFILE,
  MOCK_TOKEN_RESPONSE,
} from "./fixtures";

async function mockApiRoutes(page: Page) {
  await page.route(/\/api\/v1\//, async (route) => {
    const { pathname } = new URL(route.request().url());

    if (pathname.includes("/auth/token")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_TOKEN_RESPONSE),
      });
    }

    if (pathname.includes("/contributors/me")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_PROFILE),
      });
    }

    if (pathname.includes("/gap")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_GAP_RESPONSE),
      });
    }

    if (pathname.includes("/cells")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_CELLS_RESPONSE),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({}),
    });
  });
}

async function loginViaUi(page: Page) {
  await mockApiRoutes(page);
  await page.goto("/login");

  const usernameInput = page
    .getByLabel(/username/i)
    .or(page.locator('input[name="username"], input[type="text"]'))
    .first();
  const passwordInput = page
    .getByLabel(/password/i)
    .or(page.locator('input[name="password"], input[type="password"]'))
    .first();
  const submitButton = page
    .getByRole("button", { name: /sign in|log in|login|submit|connect/i })
    .or(page.locator('button[type="submit"]'))
    .first();

  await usernameInput.fill("tester");
  await passwordInput.fill("TestPass123!");
  await submitButton.click();

  await expect(page).toHaveURL(/\/map/);
}

test.describe("AltiSignal coverage map", () => {
  test("redirects to login when unauthenticated", async ({ page }) => {
    await page.goto("/map");
    await expect(page).toHaveURL(/\/login/);
  });

  test("login flow", async ({ page }) => {
    await loginViaUi(page);
    await expect(page).toHaveURL(/\/map/);
  });

  test("map page loads", async ({ page }) => {
    await loginViaUi(page);

    const mapCanvasOrContainer = page
      .locator(
        ".maplibregl-canvas, .maplibregl-map, [data-testid='map-container'], [data-testid='coverage-map']"
      )
      .first();
    await expect(mapCanvasOrContainer).toBeVisible({ timeout: 15000 });
  });

  test("altitude slider visible", async ({ page }) => {
    await loginViaUi(page);

    const slider = page
      .locator('[data-testid="altitude-slider"], input[type="range"], [role="slider"]')
      .first();
    await expect(slider).toBeVisible();
    await expect(page.getByText(/\b(30|60|90|120)\s?m\b/i).first()).toBeVisible();
  });

  test("legend visible", async ({ page }) => {
    await loginViaUi(page);

    const legend = page
      .locator('[data-testid="coverage-legend"], [data-testid="legend"], [aria-label*="legend" i]')
      .or(page.getByText(/legend|rsrp|coverage|signal/i))
      .first();
    await expect(legend).toBeVisible();
  });
});
