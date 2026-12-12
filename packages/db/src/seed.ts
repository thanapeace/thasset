import { createDb } from "./client";
import { seed } from "./seed-data";

const db = createDb();
seed(db)
  .then(() => console.log("seed done"))
  .finally(() => db.$client.end());
