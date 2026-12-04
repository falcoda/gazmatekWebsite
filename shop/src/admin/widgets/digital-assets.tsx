import { defineWidgetConfig } from "@medusajs/admin-sdk";
import type { DetailWidgetProps, AdminProduct } from "@medusajs/framework/types";
import { Badge, Button, Container, Heading, Input, Text, toast } from "@medusajs/ui";
import { type ChangeEvent, useCallback, useEffect, useState } from "react";

type VariantAsset = {
  id: string;
  title: string;
  digital_asset: { id: string; title: string; file_name: string } | null;
};

const API = "/admin/digital-assets";

/**
 * "Digital files" card on the product page: attach, replace or remove the
 * downloadable file of each variant. A variant with a file is delivered as a
 * download link by email after payment. Digital products should have no
 * shipping profile and no inventory, so checkout skips shipping for them.
 */
const DigitalAssetsWidget = ({ data: product }: DetailWidgetProps<AdminProduct>) => {
  const [variants, setVariants] = useState<VariantAsset[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const res = await fetch(`${API}?product_id=${encodeURIComponent(product.id)}`, {
      credentials: "include",
    });
    if (!res.ok) {
      toast.error("Could not load the digital files");
      return;
    }
    const body = (await res.json()) as { variants: VariantAsset[] };
    setVariants(body.variants);
  }, [product.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const upload = async (variantId: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const form = new FormData();
    form.append("variant_id", variantId);
    form.append("title", titles[variantId] ?? "");
    form.append("file", file);

    setBusy(variantId);
    try {
      const res = await fetch(API, { method: "POST", body: form, credentials: "include" });
      if (!res.ok) throw new Error(await res.text());
      toast.success(`${file.name} attached`);
      await load();
    } catch {
      toast.error("Upload failed (max 300 MB)");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (variant: VariantAsset) => {
    if (!variant.digital_asset) return;
    setBusy(variant.id);
    try {
      const res = await fetch(`${API}/${variant.digital_asset.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error(await res.text());
      toast.success("File detached");
      await load();
    } catch {
      toast.error("Could not detach the file");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">Digital files</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          Buyers of a variant with a file get a download link by email and on the
          order confirmation page.
        </Text>
      </div>
      {variants.map((variant) => (
        <div key={variant.id} className="flex flex-col gap-2 px-6 py-4">
          <div className="flex items-center justify-between gap-2">
            <Text weight="plus">{variant.title}</Text>
            {variant.digital_asset ? (
              <Badge color="green">{variant.digital_asset.file_name}</Badge>
            ) : (
              <Badge color="grey">No file</Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Input
              size="small"
              placeholder="Title shown to the buyer (optional)"
              value={titles[variant.id] ?? ""}
              onChange={(e) => setTitles((t) => ({ ...t, [variant.id]: e.target.value }))}
            />
            <Button size="small" variant="secondary" isLoading={busy === variant.id} asChild>
              <label>
                {variant.digital_asset ? "Replace" : "Upload"}
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => void upload(variant.id, e)}
                />
              </label>
            </Button>
            {variant.digital_asset && (
              <Button
                size="small"
                variant="danger"
                disabled={busy === variant.id}
                onClick={() => void remove(variant)}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      ))}
    </Container>
  );
};

export const config = defineWidgetConfig({
  zone: "product.details.after",
});

export default DigitalAssetsWidget;
