const express = require('express');
const app = express();
const PORT = 3000;

app.use(express.json());

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Некорректный формат JSON в теле запроса'
      }
    });
  }
  next();
});

const MAX_LENGTH = 10000;

app.post('/api/v1/string-index', (req, res) => {
  const { first, second } = req.body || {};

  if (typeof first !== 'string' || typeof second !== 'string') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Поля "first" и "second" обязательны и должны передаваться в виде строк'
      }
    });
  }

  if (first.trim().length === 0 || second.trim().length === 0) {
    return res.status(400).json({
      error: {
        code: 'EMPTY_STRING',
        message: 'Передана пустая строка или строка только из пробелов'
      }
    });
  }

  if (first.length > MAX_LENGTH || second.length > MAX_LENGTH) {
    return res.status(400).json({
      error: {
        code: 'STRING_TOO_LONG',
        message: `Длина строки не должна превышать ${MAX_LENGTH} символов`
      }
    });
  }

  const index = first.indexOf(second);

  console.log(`[Сервер] first="${first}", second="${second}" -> index=${index}`);

  return res.status(200).json({
    data: {
      first,
      second,
      index
    }
  });
});

app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});