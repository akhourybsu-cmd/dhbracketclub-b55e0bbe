import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { withTimeout, QUERY_TIMEOUT_MS } from "@/lib/asyncGuards";

export function jerseyInk(color: string) {
  if (!/^#[a-f\d]{6}$/i.test(color)) return "#fff";
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(color.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#101521" : "#fff";
}

export function useLeagueCrest(path: string, size: number) {
  const object = size <= 64 ? path.replace(/\/mark\.png$/, "/thumb.png") : path;
  return useQuery({
    queryKey: ["call-sheet-crest", object],
    queryFn: async () => {
      const { data, error } = await withTimeout(
        supabase.storage.from("csf-crests").createSignedUrl(object, 900),
        QUERY_TIMEOUT_MS,
        "League crest",
      );
      if (error || !data) throw new Error("Crest unavailable.");
      return data.signedUrl;
    },
    staleTime: 8 * 60 * 1000,
    gcTime: 9 * 60 * 1000,
    retry: 1,
  });
}
