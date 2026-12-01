async function callTusharAi(prompt) {
  const endpoint = process.env.TUSHAR_AI_ENDPOINT;
  const apiKey = process.env.TUSHAR_AI_KEY;
  if (!endpoint || !apiKey) {
    throw new Error("TUSHAR_AI_ENDPOINT or TUSHAR_AI_KEY is not configured");
  }

  const isResponsesApi = endpoint.includes("/responses");
  const payload = isResponsesApi
    ? { model: "gpt-5-mini", input: prompt }
    : { messages: [{ role: "user", content: prompt }] };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": apiKey
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    throw new Error(`Tushar AI error ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  return (
    data?.output_text ||
    data?.output?.[0]?.content?.[0]?.text ||
    data?.choices?.[0]?.message?.content ||
    JSON.stringify(data)
  );
}
