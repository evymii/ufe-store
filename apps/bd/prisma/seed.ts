/**
 * Development seed. Idempotent: safe to run repeatedly.
 *
 * Creates the platform-managed library (admin account, categories, colours, fonts). The store's
 * 3D models come from apps/fd/public via `pnpm models:sync` and its logos from the admin.
 *
 * `--demo` also adds the Northbridge demo catalogue (placeholder logos, the procedural "Classic
 * Hoodie" model and one configured product) for an empty development database. Never run it
 * against the store's database: `models:sync` would archive the model and the logos are fake.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Prisma } from "@prisma/client";
import {
  DEFAULT_CURRENCY,
  DEFAULT_LIMITS,
  DEFAULT_TOOLS,
  type ProductConfiguration,
} from "@ums/shared";
import { prisma } from "../src/config/prisma";
import { storeAsset } from "../src/modules/assets/asset.service";
import { env } from "../src/config/env";
import { syncStaffAccount } from "../src/modules/auth/staff-account";
import { validateGlb } from "../src/modules/models/model-validator";
import { presetsFromBounds } from "../src/modules/models/models.service";
import { buildFromDraft, draftInclude } from "../src/modules/customization/configuration.builder";

const here = path.dirname(fileURLToPath(import.meta.url));
const asset = (...p: string[]) => readFileSync(path.join(here, "seed-assets", ...p));

async function main() {
  if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD)
    throw new Error("Set ADMIN_USERNAME and ADMIN_PASSWORD in apps/bd/.env");
  await syncStaffAccount();
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: env.ADMIN_EMAIL } });

  const university = await prisma.university.upsert({
    where: { slug: "northbridge" },
    update: {},
    create: { name: "Northbridge University", slug: "northbridge" },
  });

  const categories = Object.fromEntries(
    await Promise.all(
      [
        {
          slug: "hoodies",
          name: "Hoodies",
          sortOrder: 0,
          description: "Heavyweight fleece hoodies, customisable in 3D.",
        },
        { slug: "t-shirts", name: "T-Shirts", sortOrder: 1, description: "Everyday cotton tees." },
        {
          slug: "accessories",
          name: "Accessories",
          sortOrder: 2,
          description: "Caps, totes and more.",
        },
      ].map(async (c) => [
        c.slug,
        await prisma.category.upsert({
          where: { slug: c.slug },
          update: {},
          create: { ...c, status: "PUBLISHED" },
        }),
      ]),
    ),
  );

  const colorDefs = [
    ["Navy", "#14213D"],
    ["Crimson", "#9E1B32"],
    ["Forest", "#1F4D3A"],
    ["Heather Grey", "#A7A9AC"],
    ["Black", "#151515"],
    ["White", "#F4F4F2"],
    ["Gold", "#C9A227"],
  ] as const;
  const colors: Record<string, { id: string }> = {};
  for (const [name, hex] of colorDefs) {
    colors[name] =
      (await prisma.color.findFirst({ where: { name, deletedAt: null } })) ??
      (await prisma.color.create({ data: { name, hex, status: "PUBLISHED" } }));
  }

  async function seedLogo(
    file: string,
    name: string,
    description: string,
    tintable: boolean,
    tints: string[],
  ) {
    const existing = await prisma.logo.findFirst({ where: { name, deletedAt: null } });
    if (existing) return existing;
    const a = await storeAsset({
      kind: "LOGO",
      buffer: asset("logos", file),
      originalName: file,
      userId: admin.id,
    });
    return prisma.logo.create({
      data: {
        name,
        description,
        tintable,
        status: "PUBLISHED",
        assetId: a.id,
        aspectRatio: a.width! / a.height!,
        colors: { create: tints.map((t) => ({ colorId: colors[t]!.id })) },
      },
    });
  }
  const demo = process.argv.includes("--demo");
  const tints = ["White", "Gold", "Navy", "Crimson", "Black"];
  const logos = !demo
    ? []
    : [
        await seedLogo("crest.svg", "University Crest", "Full-colour official crest.", false, []),
        await seedLogo(
          "monogram.svg",
          "NU Monogram",
          "Circular monogram, single colour.",
          true,
          tints,
        ),
        await seedLogo(
          "wordmark.svg",
          "Northbridge Wordmark",
          "Official wordmark, single colour.",
          true,
          tints,
        ),
        await seedLogo(
          "badge.svg",
          "Est. 1891 Badge",
          "Heritage badge, single colour.",
          true,
          tints,
        ),
      ];

  async function seedFont(file: string, family: string, displayName: string, weight: number) {
    const existing = await prisma.font.findFirst({ where: { family, weight, deletedAt: null } });
    if (existing) return existing;
    const a = await storeAsset({
      kind: "FONT",
      buffer: asset("fonts", file),
      originalName: file,
      userId: admin.id,
    });
    return prisma.font.create({
      data: {
        family,
        displayName,
        weight,
        style: "normal",
        status: "PUBLISHED",
        assetId: a.id,
        licenseNote: "SIL Open Font License 1.1",
      },
    });
  }
  const fonts = [
    await seedFont("oswald-latin-600-normal.woff2", "Oswald", "Varsity Condensed", 600),
    await seedFont(
      "playfair-display-latin-700-normal.woff2",
      "Playfair Display",
      "Heritage Serif",
      700,
    ),
    await seedFont("inter-latin-700-normal.woff2", "Inter", "Modern Sans", 700),
  ];

  if (!demo) {
    console.log(`Seed complete. Admin: ${env.ADMIN_USERNAME}  (add --demo for the demo catalogue)`);
    return;
  }

  let model = await prisma.productModel.findFirst({
    where: { name: "Classic Hoodie", deletedAt: null },
  });
  if (!model) {
    const glb = asset("hoodie.glb");
    const a = await storeAsset({
      kind: "MODEL",
      buffer: glb,
      originalName: "hoodie.glb",
      userId: admin.id,
    });
    const report = await validateGlb(glb);
    if (!report.ok) throw new Error(`Seed hoodie failed validation: ${report.errors.join("; ")}`);
    model = await prisma.productModel.create({
      data: {
        name: "Classic Hoodie",
        assetId: a.id,
        status: "VALID",
        meshNames: report.meshes.map((m) => m.name),
        validation: report as unknown as Prisma.InputJsonValue,
        cameraPresets: presetsFromBounds(report),
      },
    });
  }

  const slug = "northbridge-classic-hoodie";
  let product = await prisma.product.findUnique({ where: { slug } });
  if (!product) {
    const garment = ["Navy", "Crimson", "Forest", "Heather Grey", "Black", "White"];
    const trim = [...garment, "Gold"];
    product = await prisma.product.create({
      data: {
        name: "Northbridge Classic Hoodie",
        slug,
        description:
          "A 400 gsm brushed-fleece pullover hoodie with a lined hood, kangaroo pocket and ribbed cuffs. Design it yourself in 3D with official Northbridge marks and your own lettering.",
        basePrice: 16_000_000,
        currency: DEFAULT_CURRENCY,
        featured: true,
        status: "PUBLISHED",
        categoryId: categories["hoodies"]!.id,
        universityId: university.id,
        variants: {
          create: ["XS", "S", "M", "L", "XL", "XXL"].map((size, i) => ({
            sku: `NB-HOOD-${size}`,
            size,
            stock: size === "XS" ? 0 : 40,
            priceDelta: size === "XXL" ? 1_000_000 : 0,
            sortOrder: i,
          })),
        },
        customization: {
          create: {
            modelId: model.id,
            tools: DEFAULT_TOOLS as unknown as Prisma.InputJsonValue,
            limits: {
              ...DEFAULT_LIMITS,
              maxElements: 12,
              logoWidthCm: { min: 4, max: 28, default: 12 },
            } as unknown as Prisma.InputJsonValue,
          },
        },
        zones: {
          create: [
            {
              key: "body",
              label: "Body",
              meshNames: ["Body", "Pocket"],
              palette: garment,
              def: "Navy",
            },
            {
              key: "sleeves",
              label: "Sleeves",
              meshNames: ["LeftSleeve", "RightSleeve"],
              palette: garment,
              def: "Navy",
            },
            { key: "hood", label: "Hood", meshNames: ["Hood"], palette: garment, def: "Navy" },
            {
              key: "lining",
              label: "Hood lining",
              meshNames: ["HoodLining"],
              palette: trim,
              def: "Heather Grey",
            },
            {
              key: "cuffs",
              label: "Cuffs & waistband",
              meshNames: ["Cuffs", "Waistband"],
              palette: trim,
              def: "Navy",
            },
            {
              key: "drawstrings",
              label: "Drawstrings",
              meshNames: ["Drawstrings"],
              palette: ["White", "Gold", "Black", "Heather Grey"],
              def: "White",
            },
          ].map((z, i) => ({
            key: z.key,
            label: z.label,
            meshNames: z.meshNames,
            sortOrder: i,
            defaultColorId: colors[z.def]!.id,
            colors: { create: z.palette.map((c, j) => ({ colorId: colors[c]!.id, sortOrder: j })) },
          })),
        },
        // Logos and text may go anywhere on the printable fabric parts (whole-mesh regions).
        // Lining, drawstrings and metal hardware are excluded. Admins can narrow these to
        // specific print areas (e.g. a 24 × 26 cm chest panel) — see docs/3d-model-guidelines.md.
        regions: {
          create: (
            [
              ["body", "Body", "Body", 6],
              ["pocket", "Pocket", "Pocket", 2],
              ["leftSleeve", "Left sleeve", "LeftSleeve", 2],
              ["rightSleeve", "Right sleeve", "RightSleeve", 2],
              ["hood", "Hood", "Hood", 2],
              ["cuffs", "Cuffs", "Cuffs", 2],
              ["waistband", "Waistband", "Waistband", 2],
            ] as const
          ).map(([key, label, meshName, maxElements], sortOrder) => ({
            key,
            label,
            meshName,
            uMin: 0,
            vMin: 0,
            uMax: 1,
            vMax: 1,
            allowedTypes: ["logo", "text"],
            maxElements,
            sortOrder,
          })),
        },
        logos: { create: logos.map((l, i) => ({ logoId: l.id, sortOrder: i })) },
        fonts: { create: fonts.map((f, i) => ({ fontId: f.id, sortOrder: i })) },
        colors: {
          create: ["White", "Gold", "Navy", "Crimson", "Black", "Heather Grey"].map((c, i) => ({
            colorId: colors[c]!.id,
            sortOrder: i,
          })),
        },
      },
    });

    const draft = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
      include: draftInclude,
    });
    const { configuration, errors } = buildFromDraft(draft);
    if (errors.length) throw new Error(`Seed configuration invalid: ${errors.join("; ")}`);
    const snapshot: ProductConfiguration = {
      ...configuration,
      version: 1,
      publishedAt: new Date().toISOString(),
    };
    await prisma.configurationRelease.create({
      data: {
        productId: product.id,
        version: 1,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
        publishedById: admin.id,
      },
    });
  }

  console.log(`Seed complete. Admin: ${env.ADMIN_USERNAME}  Product: /products/${slug}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
