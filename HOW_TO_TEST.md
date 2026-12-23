# Локальное тестирование

## 1. Сборка

```bash
npm install       # только если node_modules нет
npm run build     # собрать в build/
npm run images    # только если менялись картинки в assets/sets/
```

## 2. Загрузить в Chrome

1. Открыть `chrome://extensions`
2. Включить **Developer mode** (переключатель справа вверху)
3. Нажать **Load unpacked** → выбрать **корневую папку проекта** (`adsToArt/`), не `build/`
   > `manifest.json` лежит в корне и сам ссылается на `build/` внутри

## 3. После изменений

| Что изменил | Что сделать |
|---|---|
| Только JS/CSS контент-скрипт | `npm run build` → кнопка **⟳** на карточке расширения |
| `manifest.json` (permissions, DNR rules) | `npm run build` → **Remove** расширение → **Load unpacked** заново |
| Popup (`popup.html`, `popup.js`) | `npm run build` → закрыть и открыть попап |

## 4. Проверка работы

- **Инлайн-реклама заменяется картинкой**: открыть любой новостной сайт
- **DNR-блокировка работает**: DevTools → Network → фильтр `blocked` — должны быть запросы к `pagead2.googlesyndication.com`, `doubleclick.net` и т.д.
- **Модальная реклама скрывается**: сайт с попап-рекламой — попап должен исчезнуть без замены картинкой
- **Вайтлист работает**: добавить текущий сайт в вайтлист → перезагрузить страницу → реклама не трогается

## 5. Тестовая страница без расширения

`test/harness.html` запускает собранный `build/content.bundle.js` с поддельным `chrome` API.
Там собраны основные кейсы: GPT-слот, заблокированный AdSense, 320×50, ссылка-реклама,
скрытый слот, два объявления в сайдбаре, дубликаты в одной точке, динамическая реклама,
ложные срабатывания (uploads iframe, `.needsclick`, Яндекс-карта), оверлей.

```bash
npm run build
python3 -m http.server 8765 --bind 127.0.0.1
```

Открыть http://localhost:8765/test/harness.html (параметры: `?set=set_cats`, `?enabled=0`, `?whitelist=localhost`).

Попап без расширения: http://localhost:8765/test/popup.html
(параметры: `?tab=https://news.example.com/a`, `?whitelist=example.com,reddit.com`, `?enabled=0`, `?set=set_cats`;
записи в storage видны в консоли).

## 6. Отладка

```
DevTools → Console  — ошибки контент-скрипта
DevTools → Application → Storage → Extension storage — saved settings
chrome://extensions → Errors — ошибки service worker / manifest
```
