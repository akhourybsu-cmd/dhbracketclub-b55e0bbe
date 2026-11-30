import { installHomeFixture } from "./dh-home-fixture.mjs";
export async function installChatFixture(page) {
  await installHomeFixture(page);
  // WebKit routes object URLs through its network inspector. Let the browser
  // decode only the local files selected in this isolated page.
  await page.route(/^blob:/, route => {
    const { origin } = new URL(route.request().url());
    return origin === new URL(page.url()).origin ? route.continue() : route.abort();
  });
  await page.route("**/src/integrations/supabase/client.ts*", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: "export {supabase} from '/scripts/fixtures/chat-backend.ts';",
    }),
  );
  await page.route("**/src/hooks/useSoundEffect.ts*", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: "const play=()=>{};export const useSoundEffect=()=>({play});",
    }),
  );
}
