import { describe, expect, it } from "vitest";
import { planSync, PUBLIC_MODELS, type ExistingModel } from "../src/modules/models/public-models";

const model = (over: Partial<ExistingModel>): ExistingModel => ({
  id: "m",
  name: "Model",
  publicSource: null,
  productCount: 0,
  ...over,
});

describe("planSync", () => {
  it("uploads public folders that have a file and no model", () => {
    const plan = planSync([], ["tshirt", "zipup"]);
    expect(plan.upload).toEqual(["tshirt", "zipup"]);
    expect(plan.archive).toEqual([]);
  });

  it("keeps a folder's model, matched by source even after a rename", () => {
    const plan = planSync(
      [model({ id: "t", name: "Renamed", publicSource: "tshirt" })],
      ["tshirt"],
    );
    expect(plan.upload).toEqual([]);
    expect(plan.existing).toEqual([{ source: "tshirt", id: "t" }]);
  });

  it("adopts the model published before the sync by its name", () => {
    const name = PUBLIC_MODELS.hoodie.adoptName!;
    const plan = planSync([model({ id: "h", name })], ["hoodie"]);
    expect(plan.adopt).toEqual([{ source: "hoodie", id: "h" }]);
    expect(plan.upload).toEqual([]);
    expect(plan.archive).toEqual([]);
  });

  it("archives models from no public folder, unless products use them", () => {
    const seed = model({ id: "seed", name: "Classic Hoodie" });
    const used = model({ id: "used", name: "Upload", productCount: 2 });
    const plan = planSync([seed, used], []);
    expect(plan.archive).toEqual([seed]);
    expect(plan.blocked).toEqual([used]);
  });

  it("keeps a folder's model when its file is missing locally", () => {
    const plan = planSync([model({ id: "z", publicSource: "zipup" })], []);
    expect(plan.archive).toEqual([]);
    expect(plan.existing).toEqual([{ source: "zipup", id: "z" }]);
  });
});
