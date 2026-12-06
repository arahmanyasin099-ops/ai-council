export const config = {
  maxDuration: 60
};

export default async function handler(req, res) {
  if (req.method === "GET") {
    return res.status(200).send("AI COUNCIL is running!");
  }

  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  const env = process.env;

  if (
    env.WEBHOOK_SECRET &&
    req.headers["x-telegram-bot-api-secret-token"] !== env.WEBHOOK_SECRET
  ) {
    return res.status(401).send("Unauthorized");
  }

  try {
    const update = req.body;
    const message = update?.message;

    if (!message?.text || message.from?.is_bot) {
      return res.status(200).send("OK");
    }

    const chatId = message.chat.id;
    const text = message.text.trim();

    if (
      message.chat.type !== "private" &&
      !text.startsWith("/ask")
    ) {
      return res.status(200).send("OK");
    }

    const question = text.replace(/^\/ask(@\w+)?\s*/i, "").trim();

    if (!question) {
      await sendTelegram(env.TELEGRAM_TOKEN, chatId,
        "اكتب سؤالك بعد الأمر /ask"
      );
      return res.status(200).send("OK");
    }

    await sendTelegram(
      env.TELEGRAM_TOKEN,
      chatId,
      "🧠 بدأ مجلس الذكاء الاصطناعي مناقشة سؤالك..."
    );

    const first = await askAI(
      env.OPENROUTER_KEY,
      `أنت المستشار الرئيسي. أجب بدقة باللغة العربية:\n${question}`
    );

    const critique = await askAI(
      env.OPENROUTER_KEY,
      `أنت الناقد. راجع إجابة المستشار وحدد الأخطاء والنواقص والتحسينات.

السؤال: ${question}

الإجابة:
${first}`
    );

    const finalAnswer = await askAI(
      env.OPENROUTER_KEY,
      `أنت المستشار الرئيسي. راجع النقد وقدم إجابة نهائية متوازنة باللغة العربية.

السؤال:
${question}

الإجابة الأولى:
${first}

النقد:
${critique}`
    );

    const result =
      "🧠 AI COUNCIL\n\n" +
      "👨‍💼 المستشار:\n" + first +
      "\n\n⚖️ الناقد:\n" + critique +
      "\n\n🏆 الإجابة النهائية:\n" + finalAnswer;

    await sendTelegram(env.TELEGRAM_TOKEN, chatId, result);

    return res.status(200).send("OK");

  } catch (error) {
    console.error(error);
    return res.status(500).send("Internal Server Error");
  }
}

async function askAI(apiKey, prompt) {
  const response = await fetch(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openrouter/free",
        messages: [
          {
            role: "user",
            content: prompt
          }
        ]
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || "OpenRouter error");
  }

  return data.choices?.[0]?.message?.content ||
    "لم يتمكن النموذج من الإجابة.";
}

async function sendTelegram(token, chatId, text) {
  const chunks = text.match(/[\s\S]{1,3500}/g) || [text];

  for (const chunk of chunks) {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: chunk
        })
      }
    );

    if (!response.ok) {
      throw new Error("Telegram message failed");
    }
  }
}
