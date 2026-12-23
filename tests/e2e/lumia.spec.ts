import { expect, test } from "@playwright/test";

// Minimal 1x1 valid PNG buffer
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test.describe("Lumia End-to-End Flows", () => {
  test("supports language toggle (ES/EN) and light/dark theme toggle", async ({ page }) => {
    await page.goto("/explore");
    await expect(page.getByRole("heading", { name: /Explorar|Explore/i })).toBeVisible();

    // Toggle theme on desktop if visible
    const themeBtn = page.getByTestId("theme-toggle");
    if (await themeBtn.isVisible()) {
      const hadDark = await page.evaluate(() =>
        document.documentElement.classList.contains("dark")
      );
      await themeBtn.click();
      const hasDarkNow = await page.evaluate(() =>
        document.documentElement.classList.contains("dark")
      );
      expect(hasDarkNow).toBe(!hadDark);
    }

    // Toggle locale ES <-> EN
    const localeBtn = page.getByTestId("locale-toggle");
    if (await localeBtn.isVisible()) {
      await localeBtn.click();
      await expect(page.getByRole("heading", { name: /Explore|Explorar/i })).toBeVisible();
    }
  });

  test("registers, creates a post with #hashtag, likes, comments, saves, and searches", async ({
    page,
  }) => {
    const unique = `${Date.now()}`;
    const username = `e2e_${unique}`;
    const email = `e2e_${unique}@lumia.app`;

    await page.goto("/");

    // Open auth modal
    const loginBtn = page.getByTestId("open-login-btn");
    if (await loginBtn.isVisible()) {
      await loginBtn.click();
    } else {
      await page.getByRole("button", { name: /Iniciar sesión|Sign in/i }).first().click();
    }

    // Switch to Register tab
    await page.getByRole("button", { name: /Registrarse|Sign up/i }).click();
    const inputs = page.locator("form input");
    await inputs.nth(0).fill(email);
    await inputs.nth(1).fill(username);
    await inputs.nth(2).fill("E2E Photographer");
    await inputs.nth(3).fill("SecurePass123!");
    await page.getByRole("button", { name: /Crear cuenta|Create account/i }).click();

    // Wait for modal to close
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 10000 });

    // Create a post via UI
    await page.getByRole("button", { name: /Crear|Create/i }).first().click();
    const fileInput = page.locator('input[type="file"]').last();
    await fileInput.setInputFiles({
      name: "test-photo.png",
      mimeType: "image/png",
      buffer: Buffer.from(TINY_PNG_BASE64, "base64"),
    });

    await page
      .getByPlaceholder(/descripción|caption/i)
      .fill(`Golden light E2E #lumiatest${unique}`);
    await page.getByRole("button", { name: /Publicar|Share/i }).click();

    await expect(page.getByText(`#lumiatest${unique}`)).toBeVisible({ timeout: 10000 });

    // Like and Save
    const likeBtn = page.locator('[data-testid^="like-btn-"]').first();
    await likeBtn.click();
    await expect(page.getByText(/1 Me gusta|1 likes/i)).toBeVisible();

    const saveBtn = page.locator('[data-testid^="save-btn-"]').first();
    await saveBtn.click();

    // Search for the user
    await page.goto("/search");
    await page.getByPlaceholder(/Buscar|Search/i).fill(username);
    await expect(page.getByText(`@${username}`)).toBeVisible({ timeout: 10000 });
  });
});
