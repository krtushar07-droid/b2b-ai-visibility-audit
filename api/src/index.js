const { app } = require("@azure/functions");

const VENDORS = [
  { id: "V01", name: "Darwinbox", cat: "HRMS & Payroll", aliases: ["darwinbox"] },
  { id: "V02", name: "Keka HR", cat: "HRMS & Payroll", aliases: ["keka hr", "keka"] },
  { id: "V03", name: "PeopleStrong", cat: "HRMS & Payroll", aliases: ["peoplestrong"] },
  { id: "V04", name: "Zoho People", cat: "HRMS & Payroll", aliases: ["zoho people"] },
  { id: "V05", name: "HROne", cat: "HRMS & Payroll", aliases: ["hrone", "hr one"] },
  { id: "V06", name: "zingHR", cat: "HRMS & Payroll", aliases: ["zinghr", "zing hr"] },
  { id: "V07", name: "GreytHR", cat: "HRMS & Payroll", aliases: ["greythr", "greyt hr"] },
  { id: "V08", name: "RazorpayX Payroll", cat: "HRMS & Payroll", aliases: ["razorpayx payroll", "razorpay x payroll"] },
  { id: "V09", name: "Workday", cat: "HRMS & Payroll", aliases: ["workday"] },
  { id: "V10", name: "BambooHR", cat: "HRMS & Payroll", aliases: ["bamboohr", "bamboo hr"] },
  { id: "V11", name: "Zoho CRM", cat: "CRM & Sales", aliases: ["zoho crm"] },
  { id: "V12", name: "Freshsales", cat: "CRM & Sales", aliases: ["freshsales", "freshworks crm"] },
  { id: "V13", name: "Salesforce", cat: "CRM & Sales", aliases: ["salesforce"] },
  { id: "V14", name: "HubSpot", cat: "CRM & Sales", aliases: ["hubspot"] },
  { id: "V15", name: "LeadSquared", cat: "CRM & Sales", aliases: ["leadsquared", "lead squared"] },
  { id: "V16", name: "Pipedrive", cat: "CRM & Sales", aliases: ["pipedrive"] },
  { id: "V17", name: "Bitrix24", cat: "CRM & Sales", aliases: ["bitrix24", "bitrix 24"] },
  { id: "V18", name: "Creatio", cat: "CRM & Sales", aliases: ["creatio"] },
  { id: "V19", name: "SugarCRM", cat: "CRM & Sales", aliases: ["sugarcrm", "sugar crm"] },
  { id: "V20", name: "EngageBay", cat: "CRM & Sales", aliases: ["engagebay", "engage bay"] },
  { id: "V21", name: "Happay", cat: "Finance, Billing & Ops", aliases: ["happay"] },
  { id: "V22", name: "Zoho Books", cat: "Finance, Billing & Ops", aliases: ["zoho books"] },
  { id: "V23", name: "TallyPrime", cat: "Finance, Billing & Ops", aliases: ["tallyprime", "tally prime", "tally"] },
  { id: "V24", name: "ClearTax", cat: "Finance, Billing & Ops", aliases: ["cleartax", "clear tax", "clear"] },
  { id: "V25", name: "Chargebee", cat: "Finance, Billing & Ops", aliases: ["chargebee"] },
  { id: "V26", name: "Khatabook", cat: "Finance, Billing & Ops", aliases: ["khatabook", "khata book"] },
  { id: "V27", name: "Vyapar", cat: "Finance, Billing & Ops", aliases: ["vyapar"] },
  { id: "V28", name: "MyBillBook", cat: "Finance, Billing & Ops", aliases: ["mybillbook", "my bill book"] },
  { id: "V29", name: "ServiceNow", cat: "Finance, Billing & Ops", aliases: ["servicenow", "service now"] },
  { id: "V30", name: "Razorpay POS", cat: "Finance, Billing & Ops", aliases: ["razorpay pos"] }
];

function scoreVendors(text) {
  const lower = (text || "").toLowerCase();
  const urls = text.match(/https?:\/\/[^\s)]+/gi) || [];
  const matches = [];
  for (const v of VENDORS) {
    let earliestIdx = Infinity;
    let count = 0;
    for (const alias of v.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const found = [...lower.matchAll(new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "gi"))];
      if (found.length > 0) {
        count += found.length;
        if (found[0].index < earliestIdx) earliestIdx = found[0].index;
      }
    }
    if (count > 0) {
      const slug = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
      const linkedUrls = urls.filter(u => u.toLowerCase().includes(slug) || v.aliases.some(a => u.toLowerCase().includes(a.replace(/\s+/g, ""))));
      matches.push({ vendorId: v.id, name: v.name, cat: v.cat, count, earliestIdx, links: linkedUrls.length });
    }
  }
  matches.sort((a, b) => a.earliestIdx - b.earliestIdx);
  return matches.map((m, idx) => ({ ...m, rank: idx + 1 }));
}

async function callGemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not configured");
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    }
  );
  const rawBody = await res.text();
  if (!res.ok) throw new Error(`Gemini error ${res.status}: ${rawBody || "(empty response body)"}`);
  if (!rawBody) throw new Error("Gemini returned an empty response body");
  const data = JSON.parse(rawBody);
  return data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("\n") || "";
}

async function callDeepSeek(prompt) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error("DEEPSEEK_API_KEY is not configured");
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "deepseek-flash", messages: [{ role: "user", content: prompt }], stream: false })
  });
  const rawBody = await res.text();
  if (!res.ok) throw new Error(`DeepSeek error ${res.status}: ${rawBody || "(empty response body)"}`);
  if (!rawBody) throw new Error("DeepSeek returned an empty response body");
  const data = JSON.parse(rawBody);
  return data?.choices?.[0]?.message?.content || "";
}

async function callTusharAi(prompt) {
  const endpoint = process.env.TUSHAR_AI_ENDPOINT;
  const apiKey = process.env.TUSHAR_AI_KEY;
  if (!endpoint || !apiKey) {
    throw new Error("TUSHAR_AI_ENDPOINT or TUSHAR_AI_KEY is not configured");
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": apiKey
    },
    body: JSON.stringify({
      model: "gpt-5-mini",
      input: prompt
    })
  });

  const rawBody = await res.text();
  if (!res.ok) {
    throw new Error(`Tushar AI HTTP ${res.status}: ${rawBody || "(empty response body)"}`);
  }
  if (!rawBody) {
    throw new Error("Tushar AI returned HTTP 200 with an empty body");
  }

  let data;
  try {
    data = JSON.parse(rawBody);
  } catch {
    return rawBody;
  }

  const outputText =
    data?.output_text ||
    data?.output
      ?.filter((item) => item?.type === "message")
      ?.flatMap((item) => item?.content || [])
      ?.filter((c) => c?.type === "output_text" || typeof c?.text === "string")
      ?.map((c) => c.text)
      ?.join("\n")
      ?.trim() ||
    data?.choices?.[0]?.message?.content;

  return outputText || JSON.stringify(data);
}

app.http("audit", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request) => {
    try {
      const bodyText = await request.text();
      const { engine, prompt } = bodyText ? JSON.parse(bodyText) : {};
      if (!prompt || !engine) {
        return { status: 400, jsonBody: { error: "Both engine and prompt are required." } };
      }

      let text = "";
      if (engine === "gemini") text = await callGemini(prompt);
      else if (engine === "deepseek") text = await callDeepSeek(prompt);
      else if (engine === "tushar_ai") text = await callTusharAi(prompt);
      else return { status: 400, jsonBody: { error: `Unsupported engine: ${engine}` } };

      return { status: 200, jsonBody: { engine, text, matches: scoreVendors(text) } };
    } catch (err) {
      return { status: 500, jsonBody: { error: err?.message || "Unknown audit error" } };
    }
  }
});
