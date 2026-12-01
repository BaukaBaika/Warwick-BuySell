# CampusSwap (formerly Warwick BuySell)

Купи-продайка для студентов и сотрудников University of Warwick: вход по одноразовому коду на университетскую почту, объявления с фото, категории и фильтры, связь с продавцом по email, «Mark as sold», жалобы и панель модератора.

> Независимый студенческий проект, не связан с University of Warwick. Не используйте официальный логотип университета.

## Статус: запущен ✅

- **Сайт:** https://campusswap.uk (GitHub Pages + домен на Cloudflare; обновляется сам после каждого push в `main`)
- **Университеты:** 166 вузов Великобритании, список в `tools/universities.py` → `python3 tools/universities.py` пересобирает `js/universities.js` и `supabase/migration-002.sql`
- **Миграции базы:** `schema.sql` → `migration-002.sql` (университеты) → `migration-003-favourites.sql` (избранное)
- **База:** Supabase, проект `warwick-buysell` (ref `osfdlqikwgqldinvkdaj`, регион eu-west-1)
- **Письма с кодом:** Resend (интеграция Resend ↔ Supabase) с адреса noreply@campusswap.uk; лимит Supabase 100 писем в час, бесплатный Resend — 3000 в месяц / 100 в день
- **Админ:** baurzhan.talipov@warwick.ac.uk (назначается автоматически при регистрации)
- **Домен:** campusswap.uk на Cloudflare (DNS: GitHub Pages + записи Resend)
- Жалобы видны во вкладке **Admin** на сайте. Письма о жалобах на почту (шаг 6 ниже) пока не подключены.

Шаги ниже уже выполнены. Они оставлены как инструкция на случай, если проект придётся поднять заново.

## Что внутри

| Файл | Что делает |
|---|---|
| `index.html`, `css/styles.css` | Страница и дизайн (фиолетовый в стиле Warwick, шрифт Lato) |
| `js/app.js` | Все экраны: вход, регистрация, каталог, объявление, продажа, «Мои объявления», админка, правила |
| `js/config.js` | **Настройки** — сюда вставляются ключи Supabase и твоя почта |
| `js/constants.js` | Категории, размеры, состояния, причины жалоб |
| `js/api-supabase.js` | Работа с настоящей базой |
| `js/api-demo.js` | Демо-режим с фейковыми данными (включается, пока ключи пустые) |
| `supabase/schema.sql` | База данных и все правила безопасности |
| `supabase/functions/notify-report/` | Письмо тебе на почту при новой жалобе |

**Правила, которые проверяет сервер (а не только сайт):**
- зарегистрироваться можно только с `@warwick.ac.uk` или `@live.warwick.ac.uk`;
- минимум 1 и максимум 6 фото, цена £0–10 000;
- нельзя держать два активных объявления с одинаковым названием;
- не больше 20 активных объявлений на человека;
- другие пользователи видят только имя и фамилию, но не почту из профиля;
- проданные и удалённые объявления пропадают из поиска;
- заблокированный пользователь ничего не может публиковать.

## Как запустить (≈30–40 минут)

### 1. База данных — Supabase (бесплатно)
1. Зарегистрируйся на [supabase.com](https://supabase.com) → **New project**. Регион — **London (eu-west-2)**, это удобно для UK GDPR.
2. **SQL Editor** → **New query** → вставь весь файл `supabase/schema.sql` → **Run**.
3. **Project Settings → API**: скопируй **Project URL** и ключ **anon public** в `js/config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`). Там же укажи свою почту в `ADMIN_EMAIL`.
   Ключ anon публичный, его можно хранить в коде. Ключ **service_role** в код **никогда** не вставляй.

### 2. Вход по коду
1. **Authentication → Sign In / Providers → Email**: Email включён, **Confirm email** включён.
2. **Authentication → Email Templates → Magic Link**: замени текст письма, чтобы приходил код, а не ссылка:
   ```html
   <h2>Your Warwick BuySell code</h2>
   <p>Enter this code to sign in: <b style="font-size:24px">{{ .Token }}</b></p>
   <p>If you didn't request it, ignore this email.</p>
   ```
   Шаблон **Confirm signup** поменяй так же — первое письмо новому пользователю идёт по нему.
3. **Authentication → URL Configuration → Site URL**: адрес сайта (см. шаг 4).

### 3. Отправка писем (обязательно для реальных пользователей)
Встроенная почта Supabase предназначена только для тестов: она шлёт очень мало писем в час и только на адреса участников твоей команды в Supabase. Чтобы коды получали все студенты, нужен свой SMTP:
1. Купи домен (например, на Namecheap или Cloudflare, ~£8–12 в год).
2. Зарегистрируйся на [resend.com](https://resend.com) (бесплатно до 3000 писем в месяц), добавь домен и DNS-записи.
3. В Supabase: **Authentication → Emails → SMTP Settings** → **Enable custom SMTP**: host `smtp.resend.com`, port `465`, user `resend`, password — API-ключ Resend, sender — `no-reply@твой-домен`.
4. Проверь: отправь код себе на Warwick-почту. Если письмо пришло в Junk или карантин, нажми «Not junk».

### 4. Выложить сайт в интернет — GitHub Pages
1. Вставь ключи в `js/config.js`, затем commit и push.
2. GitHub → репозиторий → **Settings → Pages** → Source: **Deploy from a branch** → `main` / `(root)` → **Save**.
3. Через 1–2 минуты сайт будет доступен по адресу `https://baukabaika.github.io/Warwick-BuySell/`.
   (На бесплатном GitHub Pages работает только с публичными репозиториями.)
4. Вставь этот адрес в Supabase как **Site URL** (шаг 2.3).

Свой домен можно подключить в **Settings → Pages → Custom domain**.

### 5. Сделать себя админом
Войди на сайт один раз со своей почтой и заполни имя. Потом в **SQL Editor** выполни:
```sql
insert into public.admins (user_id)
select id from auth.users where email = 'ТВОЯ_ПОЧТА@live.warwick.ac.uk';
```
Перезагрузи сайт: в шапке появится **Admin**. Там открытые жалобы, поиск по всем объявлениям, кнопки «Remove listing», «Suspend seller» и «Dismiss». Те же кнопки модератора видны на странице любого объявления.

### 6. Письма о жалобах тебе на почту (по желанию)
Без этого шага жалобы всё равно видны во вкладке **Admin**.
1. Установи [Supabase CLI](https://supabase.com/docs/guides/cli) и выполни в папке проекта:
   ```bash
   supabase login
   supabase link --project-ref ТВОЙ_REF
   supabase functions deploy notify-report --no-verify-jwt
   supabase secrets set RESEND_API_KEY=re_xxx ADMIN_EMAIL=твоя@почта WEBHOOK_SECRET=придумай-длинную-строку SITE_URL=https://baukabaika.github.io/Warwick-BuySell/ FROM_EMAIL="Warwick BuySell <reports@твой-домен>"
   ```
2. **Database → Webhooks → Create**: таблица `reports`, событие **Insert**, тип **Supabase Edge Functions** → `notify-report`, HTTP-заголовок `x-webhook-secret` = та же строка.

## Демо без базы
Пока `SUPABASE_URL` пустой, сайт работает на фейковых данных: любой Warwick-адрес, код `123456`, ты сразу админ. Для локального запуска выполни `python3 -m http.server` в папке проекта и открой http://localhost:8000.

## Юридическое
В разделе «Rules, Terms & Privacy» есть шаблон правил, отказ от ответственности и уведомление о конфиденциальности (UK GDPR). Это не юридическая консультация. Перед запуском стоит показать текст кому-то знающему (например, юристам Students' Union) и уточнить, не нарушает ли сайт правила университета об использовании почты и названия Warwick.

## Что можно добавить дальше
Редактирование объявления, «Избранное», учебные корпуса и места встречи, мобильная версия, автоматическое удаление старых объявлений.
