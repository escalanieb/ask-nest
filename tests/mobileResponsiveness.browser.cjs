const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

const base = process.env.TEST_APP_URL || "http://127.0.0.1:4173";
const timestamp = "2026-12-23T00:00:00Z";
const user = {
  id: 1,
  role: "admin",
  name: "Synthetic mobile tester",
  team: { id: 1, name: "Communications", slug: "communications" },
  capabilities: [
    "datasets.use",
    "analytics.use",
    "rss.use",
    "tipas.use",
    "ai.use",
    "chronicles.use",
    "insight.use",
  ],
};
const dataset = {
  id: 1,
  name: "Synthetic document register for mobile testing",
  entity_type: "person",
  is_active: true,
  psgc_level: "city",
  match_key_fields: ["reference"],
  field_definitions: [{ key: "reference", label: "Reference", required: true, type: "text" }],
  layer_config: { show_on_map: false },
};
const record = {
  id: 1,
  data: { reference: "Mobile record A" },
  status: "active",
  updated_at: timestamp,
};
const feed = {
  id: 1,
  name: "Synthetic shared feed",
  category: "Local",
  url: "https://example.invalid/feed",
  active: true,
  is_shared: true,
  can_manage: false,
};
const timeline = {
  id: 1,
  name: "Synthetic timeline",
  description: null,
  status: "draft",
  slug: "synthetic",
  theme: {},
  config: { categories: [], statuses: [], severities: [], features: { quotes: false } },
};
const entry = {
  id: 1,
  date: "2026-12-23",
  dateLabel: "December 23",
  title: "Synthetic entry",
  shortSummary: "Summary",
  whatHappened: "Description",
  peopleInvolved: [],
  issueCategory: "",
  impact: "",
  sourceUsed: [],
};
const conversation = {
  id: 1,
  title: "Synthetic conversation",
  messages_count: 1,
  updated_at: timestamp,
};
const story = {
  id: 1,
  title: "Synthetic analysis",
  link: "https://example.invalid/story",
  source: "Synthetic news",
  status: "done",
  analysis_type: "quick",
  analysis_subject: "Synthetic subject",
  created_at: timestamp,
  updated_at: timestamp,
  user_id: 1,
  sentiment: {
    overall_sentiment: "neutral",
    positive: "0",
    negative: "0",
    neutral: "100",
    mixed: "0",
    risk_level: "1",
    total_comments: 10,
  },
  summary: "A synthetic analysis summary.",
  main_themes: [],
  reco_action: "Synthetic action",
};
const bundles = ["North", "South"].map((name) => ({
  slug: name.toLowerCase(),
  name: `Synthetic ${name} bundle`,
  starred: true,
  enabled: true,
  source_ids: [],
  whitelist: [],
  blacklist: [],
  item_count: 0,
}));
const report = {
  focus: "Synthetic focus",
  generated_at: timestamp,
  period: { days: 30, from: "2026-12-01", to: "2026-12-23" },
  totals: { posts: 0, sources: 0, bundles: 2 },
  bundles: [],
  sources: [],
  timeline: [],
  ai: { available: false, summary: "Synthetic report summary", insights: [], classified_posts: 0 },
};
const longText = "Mobile layout verification ".repeat(100);

function getResponse(path, request, account) {
  switch (path) {
    case "/api/auth/config":
      return { password_login: true };
    case "/api/auth/login":
      return { user, token: "synthetic" };
    case "/api/auth/me":
      return account;
    case "/api/datasets":
      return [dataset];
    case "/api/datasets/1":
      return dataset;
    case "/api/datasets/1/batches":
      return { data: [] };
    case "/api/datasets/1/records":
      return { data: [record], last_page: 1, current_page: 1, total: 1 };
    case "/api/datasets/1/records/1":
      return request.method() === "PATCH"
        ? { ...record, data: request.postDataJSON().data }
        : { record, history: [] };
    case "/api/ai/asc/conversations":
      return [conversation];
    case "/api/ai/asc/conversations/1":
      return {
        ...conversation,
        messages: [{ ...record, id: 1, role: "assistant", content: longText, sources: [] }],
      };
    case "/api/admin/timelines":
      return [timeline];
    case "/api/admin/timelines/1":
      return timeline;
    case "/api/admin/timelines/1/entries":
      return { data: [entry], meta: { last_page: 1, current_page: 1, total: 1 } };
    case "/api/rss/feeds":
      return [feed];
    case "/api/rss/fetch":
      return {
        feed,
        items: Array.from({ length: 35 }, (_, i) => ({
          title: `Synthetic article ${i + 1}`,
          link: `https://example.invalid/${i + 1}`,
          published: timestamp,
          summary: longText,
          image: null,
        })),
      };
    case "/api/rss/engine/status":
      return { poller_status: "ok", session_status: "ok", source_count: 1, bundle_count: 0 };
    case "/api/rss/studio/state":
      return { sources: [], bundles, poller_status: "ok", session_status: "ok" };
    case "/api/rss/studio/reports/comparison":
      return { id: "synthetic-report", status: "queued" };
    case "/api/rss/studio/reports/comparison/synthetic-report":
      return { id: "synthetic-report", status: "completed", report };
    case "/api/rss/studio/reports/comparison/synthetic-report/posts":
      return { data: [], page: 1, last_page: 1, total: 0 };
    case "/api/news/feed":
      return { data: [{ type: "story", story }] };
    case "/api/news":
      assert.equal(request.method(), "POST");
      assert.equal(request.postDataJSON().link, story.link);
      return { data: story };
    case "/api/news/rss-source-stats":
    case "/api/rss-automations":
      return { data: [] };
    default:
      return [];
  }
}

async function openPage(browser, viewport, account = user) {
  const context = await browser.newContext({ viewport, hasTouch: viewport.width < 1024 });
  if (account) {
    await context.addInitScript((account) => {
      const owner = `${account.id}:${account.team.id}:${account.role}:${[...account.capabilities].sort().join(",")}`;
      localStorage.setItem(
        "commsdash-auth",
        JSON.stringify({
          state: { token: "synthetic", user: account },
          version: 0,
        }),
      );
      localStorage.setItem("ask-nest-session-owner", owner);
      localStorage.setItem("insight_auth_token", "synthetic-insight");
    }, account);
  }
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/ai/asc/chat") {
      if (route.request().postDataJSON()?.message === "Test stop") {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      const events = [
        { type: "token", content: "Synthetic streamed response" },
        { type: "done", conversation_id: 1 },
      ];
      return route.fulfill({
        contentType: "text/event-stream",
        body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
      });
    }
    if (url.pathname.endsWith("/synthetic-report.pdf")) return route.fulfill({ status: 503 });
    if (url.pathname.startsWith("/api/"))
      return route.fulfill({ json: getResponse(url.pathname, route.request(), account ?? user) });
    return url.origin === base ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  return { page, context, errors };
}

async function openRoute(page, path, expected) {
  await page.goto(base + path);
  await expected.waitFor();
  assert.equal(
    await page.getByText("Please switch to a larger display size", { exact: false }).count(),
    0,
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
}

async function capture(page, name) {
  const directory = process.env.TEST_SCREENSHOT_DIR;
  if (directory) await page.screenshot({ path: path.join(directory, `${name}.png`) });
}

async function checkShell(browser, width, height) {
  const { page, context, errors } = await openPage(browser, { width, height });
  try {
    const nav = page.getByRole("navigation", { name: "App navigation" });
    await openRoute(
      page,
      "/",
      page.getByRole("heading", { name: /Good (morning|afternoon|evening)/ }),
    );
    assert.equal(
      await nav.evaluate((el) => getComputedStyle(el).flexDirection),
      width < 1024 ? "row" : "column",
    );
    assert.equal(
      await nav.getByRole("link", { name: "Home" }).getAttribute("aria-current"),
      "page",
    );
    assert.ok(await nav.getByRole("button", { name: "Logout" }).isVisible());
    if ([390, 1440].includes(width)) await capture(page, `launcher-${width}`);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function checkPhone(browser) {
  const { page, context, errors } = await openPage(browser, { width: 390, height: 844 });
  try {
    await openRoute(page, "/map", page.locator(".leaflet-container"));
    const views = page.getByRole("group", { name: "Map dashboard view" });
    await views.getByRole("button", { name: "Explore" }).click();
    await page.getByRole("button", { name: dataset.name }).click();
    await views.getByRole("button", { name: "Map", exact: true }).click();
    await page.getByRole("button", { name: "Tools", exact: true }).click();
    await page.getByRole("menuitem", { name: "Results", exact: true }).click();
    await page.getByRole("region", { name: "Results panel" }).waitFor();
    assert.equal(await page.locator(".leaflet-container").isVisible(), false);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator(".leaflet-container").waitFor();
    await page.getByRole("button", { name: "Close Results panel" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await views.getByRole("button", { name: "Explore" }).click();
    assert.equal(
      await page.getByRole("button", { name: dataset.name }).getAttribute("aria-pressed"),
      "true",
    );
    await capture(page, "map-explore-390");

    await openRoute(
      page,
      "/datasets/1/records",
      page.getByText("Mobile record A", { exact: true }),
    );
    await page.getByRole("row").filter({ hasText: "Mobile record A" }).click();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const field = page.getByLabel("Reference", { exact: true });
    await field.fill("Preserved record draft");
    await page.setViewportSize({ width: 844, height: 390 });
    assert.equal(await field.inputValue(), "Preserved record draft");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText("Preserved record draft", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Close record details" }).click();
    await page.getByRole("row").filter({ hasText: "Mobile record A" }).waitFor();

    await openRoute(page, "/asc", page.getByRole("heading", { name: "ASC GPT", exact: true }));
    const composer = page.getByRole("textbox", { name: "Message ASC GPT" });
    await composer.fill("Draft before history");
    await page.getByRole("button", { name: "History", exact: true }).click();
    const history = page.getByRole("dialog", { name: "Conversation history" });
    await history.getByRole("button", { name: /^Synthetic conversation/ }).click();
    assert.equal(await composer.inputValue(), "Draft before history");
    await page.getByText(longText.trim(), { exact: true }).waitFor();
    await page.getByRole("button", { name: "Send message" }).click();
    await page.getByText("Synthetic streamed response", { exact: true }).waitFor();
    await capture(page, "asc-chat-landscape");
    await composer.fill("Test stop");
    await page.getByRole("button", { name: "Send message" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Stop response" }).click();
    await page.getByRole("button", { name: "Send message" }).waitFor();
    await page.setViewportSize({ width: 844, height: 390 });

    await openRoute(
      page,
      "/chronicles/timelines/1/entries",
      page.getByText("Synthetic entry", { exact: true }),
    );
    await openRoute(
      page,
      "/chronicles/timelines/1/settings",
      page.getByRole("textbox", { name: "Name", exact: true }),
    );
    await openRoute(
      page,
      "/chronicles/timelines/1/import",
      page.getByRole("heading", { name: "Import from Excel" }),
    );

    await openRoute(page, "/insight", page.getByRole("row").filter({ hasText: story.title }));
    const postFilters = page.getByRole("region", { name: "Post filters" });
    const type = postFilters.getByRole("combobox", { name: "Type", exact: true });
    const status = postFilters.getByRole("combobox", { name: "Status", exact: true });
    const origin = postFilters.getByRole("combobox", { name: "Added via", exact: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await type.waitFor();
    const filterBounds = await Promise.all([type.boundingBox(), status.boundingBox(), origin.boundingBox()]);
    assert.ok(filterBounds.every((bounds) => Math.abs(bounds.y - filterBounds[0].y) <= 1));
    for (const [control, value, parameter] of [
      [type, "quick", "analysis_type"],
      [status, "queued", "status"],
      [origin, "manual", "origin"],
    ]) {
      await Promise.all([
        page.waitForRequest((request) => {
          const url = new URL(request.url());
          return url.pathname.endsWith("/news/feed") && url.searchParams.get(parameter) === value;
        }),
        control.selectOption(value),
      ]);
    }
    await origin.selectOption("all");
    await status.selectOption("all");
    await type.selectOption("all");
    await page.setViewportSize({ width: 390, height: 844 });
    for (const control of [type, status, origin]) {
      const bounds = await control.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390 && bounds.height >= 44);
    }
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByRole("button", { name: "Analyse a post" }).click();
    const insight = page.getByRole("dialog", { name: "Analyse a post" });
    await insight.waitFor();
    const bounds = await insight.boundingBox();
    assert.ok(bounds.width <= 844 && bounds.height <= 390);
    await page.keyboard.press("Escape");
    await insight.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Analyse a post" }).click();
    await insight.getByRole("textbox", { name: "Post link 1" }).fill(story.link);
    await insight.getByRole("button", { name: "Analyse" }).click();
    await insight.waitFor({ state: "hidden" });
    await page.getByRole("row").filter({ hasText: story.title }).getByRole("button", { name: "Read results", exact: true }).click();
    const results = page.getByRole("dialog", { name: story.title });
    await results.waitFor();
    await page.keyboard.press("Escape");
    await results.waitFor({ state: "hidden" });
    await page.getByRole("row").filter({ hasText: story.title }).getByRole("button", { name: "Copy report", exact: true }).click();
    const exportDialog = page.getByRole("dialog", { name: "Copy report" });
    const actionCheckbox = exportDialog.getByRole("checkbox", { name: "What we suggest" });
    await actionCheckbox.focus();
    const wasChecked = await actionCheckbox.isChecked();
    await page.keyboard.press("Space");
    assert.equal(await actionCheckbox.isChecked(), !wasChecked);
    await capture(page, "insight-export-landscape");
    await exportDialog.getByRole("button", { name: "Close", exact: true }).last().click();
    await exportDialog.waitFor({ state: "hidden" });

    await openRoute(
      page,
      "/rss",
      page.getByRole("button", { name: /Synthetic article 1$/ }).first(),
    );
    await page.getByRole("button", { name: "All feeds", exact: true }).click();
    const feeds = page.getByRole("dialog", { name: "Choose a feed" });
    assert.equal(
      await feeds.getByRole("button", { name: "Manage Synthetic shared feed" }).count(),
      0,
    );
    await feeds.getByRole("button", { name: /Synthetic shared feed/ }).click();
    await page.waitForURL("**/rss?feed=1");
    await page.getByRole("button", { name: "Show more" }).click();
    assert.equal(await page.getByRole("button", { name: /Synthetic article 35$/ }).count(), 1);
    await page.getByRole("searchbox", { name: "Search articles" }).fill("Synthetic article 1");
    await page
      .getByRole("button", { name: /Synthetic article 1$/ })
      .first()
      .click();
    await page.getByRole("heading", { name: "Synthetic article 1" }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Back to articles" }).click();
    assert.equal(
      await page.getByRole("searchbox", { name: "Search articles" }).inputValue(),
      "Synthetic article 1",
    );
    await capture(page, "rss-articles-390");
    await page.getByRole("button", { name: "Feed Builder", exact: true }).click();
    await page.getByRole("navigation", { name: "Feed Builder sections" }).waitFor();
    await page.getByRole("button", { name: "Bundles", exact: true }).click();
    await page.getByRole("button", { name: "Builder tools" }).click();
    await page.getByRole("menuitem", { name: "Compare starred" }).click();
    const comparison = page.getByRole("dialog", { name: "Starred bundle comparison" });
    await comparison.getByRole("button", { name: "Select all" }).click();
    await comparison.getByRole("button", { name: "Generate report" }).click();
    await comparison.getByText("Synthetic report summary").waitFor();
    await capture(page, "rss-report-390");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      window.print = () => {};
    });
    await comparison.getByRole("button", { name: "Save as PDF" }).click();
    await page.waitForFunction(() => document.body.classList.contains("printing-bundle-report"));
    await page.emulateMedia({ media: "print" });
    assert.equal(await comparison.evaluate((el) => getComputedStyle(el).position), "static");
    const pdf = await page.pdf({ preferCSSPageSize: true });
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    await page.emulateMedia({ media: "screen" });
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await page.keyboard.press("Escape");
    await comparison.waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Automatic Analysis", exact: true }).click();
    await page.waitForURL("**/rss?view=analysis");

    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.waitForURL(base + "/");
    await page.goBack();
    await page.waitForURL("**/rss?view=analysis");
    await page.reload();
    await page.getByRole("heading", { name: "RSS Feeds", exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function checkLogin(browser) {
  const { page, context, errors } = await openPage(browser, { width: 320, height: 568 }, null);
  try {
    const email = page.getByRole("textbox", { name: "Email" });
    await openRoute(page, "/login", email);
    await email.fill("tester@example.invalid");
    await page.getByLabel("Password", { exact: true }).fill("synthetic");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("navigation", { name: "App navigation" }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function checkRouteInventory(browser, viewport) {
  const { page, context, errors } = await openPage(browser, viewport);
  try {
    for (const [route, title] of [
      ["/datasets", "Datasets"],
      ["/datasets/new", "New Dataset"],
      ["/datasets/1/edit", "Edit Dataset"],
      ["/datasets/1/upload", "Import dataset"],
      ["/chronicles", "Chronicles"],
      ["/chronicles/new", "Create a timeline"],
    ]) {
      await openRoute(page, route, page.getByRole("heading", { name: title, exact: true }));
    }
    await page.goto(base + "/auth/tala/callback");
    await page.locator("main.app-frame").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function checkViewer(browser) {
  const viewer = { ...user, role: "viewer", capabilities: ["datasets.use"] };
  const { page, context, errors } = await openPage(browser, { width: 390, height: 844 }, viewer);
  try {
    await openRoute(page, "/datasets/1/records", page.getByText("Mobile record A", { exact: true }));
    await page.getByRole("row").filter({ hasText: "Mobile record A" }).click();
    await page.getByRole("region", { name: "Record #1" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Edit", exact: true }).count(), 0);
    assert.equal(await page.getByRole("link", { name: "Upload", exact: true }).count(), 0);
    await page.goto(base + "/datasets/import");
    await page.waitForURL(base + "/");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.TEST_BROWSER_CHANNEL || "chrome" });
  try {
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
      [844, 390],
      [768, 1024],
      [1024, 768],
      [1280, 800],
      [1440, 900],
    ]) {
      await checkShell(browser, width, height);
    }
    await checkLogin(browser);
    await checkPhone(browser);
    await Promise.all([
      checkViewer(browser),
      checkRouteInventory(browser, { width: 320, height: 568 }),
      checkRouteInventory(browser, { width: 1440, height: 900 }),
    ]);
    console.log(
      "Responsive shell matrix and phone login, map, records, ASC, Chronicles, INSIGHT, and RSS passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
