export default {
  async fetch(request, env) {
    if (request.method === "GET") {
      return new Response("AI COUNCIL is running!");
    }

    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    // Verify Telegram webhook secret
    if (
      env.WEBHOOK_SECRET &&
      request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET
    ) {
      return new Response("Unauthorized", { status: 401 });
    }

    try {
      const update = await request.json();
      const message = update.message;

      if (!message || !message.text) {
        return new Response("OK");
      }

      const chatId = message.chat.id;
      const text = message.text.trim();

      // Ignore messages from bots
      if (message.from?.is_bot) {
        return new Response("OK");
      }

      // In groups, respond only to /ask commands
      if (
        message.chat.type !== "private" &&
        !text.startsWith("/ask")
      ) {
        return new Response("OK");
      }

      const question = text.replace(/^\/ask(@\w+)?\s*/i, "").trim();

      if (!question) {
        await sendTelegram(
          env.TELEGRAM_TOKEN,
          chatId,
          "اكتب سؤالك بعد الأمر /ask"
        );
        return new Response("OK");
      }

      await sendTelegram(
        env.TELEGRAM_TOKEN,
        chatId,
        "🧠 بدأ مجلس الذكاء الاصطناعي مناقشة سؤالك..."
      );

      // First advisor
      const first = await askAI(
        env.OPENROUTER_KEY,
        `أنت المستشار الرئيسي في مجلس ذكاء اصطناعي.
أجب عن السؤال بدقة ووضوح وباللغة العربية:

${question}`
      );

      // Second reviewer
      const critique = await askAI(
        env.OPENROUTER_KEY,
        `أنت الناقد والمراجع في مجلس ذكاء اصطناعي.
راجع إجابة المستشار التالية.
حدد نقاط القوة والأخطاء والنواقص، ثم اقترح تحسينات.

السؤال: ${question}

إجابة المستشار:
${first}`
      );

      // Final response
      const finalAnswer = await askAI(
        env.OPENROUTER_KEY,
        `أنت المستشار الرئيسي.
راجع نقد زميلك، وصحح إجابتك إن لزم، ثم قدم إجابة نهائية متوازنة.

السؤال:
${question}

إجابتك الأولى:
${first}

نقد زميلك:
${critique}

قدم الإجابة النهائية باللغة العربية.`
      );

      const result =
        "🧠 AI COUNCIL\n\n" +
        "👨‍💼 المستشار:\n" + first +
        "\n\n⚖️ الناقد:\n" + critique +
        "\n\n🏆 الإجابة النهائية:\n" + finalAnswer;

      await sendTelegram(env.TELEGRAM_TOKEN, chatId, result);

      return new Response("OK");

    } catch (error) {
      return new Response("Error: " + error.message, {
        status: 500
      });
    }
  }
};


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
    throw new Error(
      data.error?.message || "OpenRouter request failed"
    );
  }

  return data.choices?.[0]?.message?.content ||
    "لم يتمكن النموذج من تقديم إجابة.";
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
