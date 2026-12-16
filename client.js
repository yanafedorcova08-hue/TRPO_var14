const readline = require('readline');
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function ask(query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

(async () => {
  try {
    const first = await ask('Введите первую строку: ');
    const second = await ask('Введите вторую строку (для поиска): ');

    const response = await fetch('http://localhost:3000/api/v1/string-index', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ first, second })
    });

    const result = await response.json();

    if (response.ok) {
      console.log(`[Клиент] Индекс вхождения: ${result.data.index}`);
    } else {
      console.error(`[Клиент] Ошибка (${response.status} ${result.error.code}): ${result.error.message}`);
    }
  } catch (err) {
    console.error('[Клиент] Не удалось подключиться к серверу:', err.message);
  } finally {
    rl.close();
  }
})();