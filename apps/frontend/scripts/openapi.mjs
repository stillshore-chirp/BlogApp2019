import { z } from "zod";
import * as contracts from "../src/lib/contracts.ts";

// The same schemas validate responses in the running UI and supply inferred TS types.
const paths = {};
const schemas = {};
function add(path, method, name, status = 200) {
  const key = "/api/" + path;
  const response = { description: name ?? "No content" };
  if (name === "Image") {
    response.content = { "image/webp": {} };
  } else if (name) {
    schemas[name] ??= z.toJSONSchema(contracts[name], { io: "input" });
    delete schemas[name].$schema;
    response.content = {
      "application/json": { schema: { $ref: "#/components/schemas/" + name } },
    };
  }
  const params = Array.from(key.matchAll(/\{(\w+)\}/g), ([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: { type: "integer", minimum: 1 },
  }));
  paths[key] ??= {};
  paths[key][method] = {
    ...(params.length ? { parameters: params } : {}),
    responses: { [status]: response },
  };
}
for (const [path, name] of Object.entries({
  session: "sessionInfo",
  sidebar: "sidebar",
  articles: "articles",
  "articles/{id}": "detail",
  tags: "tags",
  "tags/{id}": "tagDetail",
  users: "people",
  "users/{id}": "userDetail",
  "images/{id}": "Image",
}))
  add(path, "get", name);
add("session", "post", "sessionInfo");
add("articles", "post", "detail", 201);
add("articles/{article_id}/comments", "post", "comment", 201);
add("preview", "post", "preview");
add("article_exports", "post", "articleArchive");
add("article_imports/preview", "post", "transferPlan");
add("article_imports", "post", "transferResult");
for (const [path, name] of Object.entries({
  profile: "profile",
  "articles/{id}": "detail",
  "tags/{id}": "tagDetail",
})) {
  for (const method of ["patch", "put"]) add(path, method, name);
}
for (const path of [
  "users/{user_id}/follow",
  "articles/{article_id}/like",
  "articles/{article_id}/bookmark",
]) {
  add(path, "post", null, 204);
  add(path, "delete", null, 204);
}
for (const path of [
  "session",
  "articles/{id}",
  "tags/{id}",
  "articles/{article_id}/comments/{id}",
]) {
  add(path, "delete", null, 204);
}
process.stdout.write(
  JSON.stringify(
    {
      openapi: "3.1.0",
      info: { title: "BlogApp2019 successful responses", version: "1.0.0" },
      paths,
      components: { schemas },
    },
    null,
    2,
  ) + "\n",
);
