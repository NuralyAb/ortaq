# SafeBet AI — Mobile (Expo)

## Требования

- **Expo Go для SDK 54** — на устройстве/эмуляторе должна быть установлена **Expo Go 54.x** (не старше).
- Если видишь ошибку **WorkletsError: Mismatch (0.7.4 vs 0.5.1)** — значит на устройстве старая версия Expo Go. Установи актуальную:
  - [Expo Go для Android (SDK 54)](https://expo.dev/go?device=true&platform=android&sdkVersion=54) или скачай **Expo Go 54.0.6** из Google Play / APKMirror.

## Запуск

```bash
npm install
npm run android          # запуск на Android-эмуляторе
npm run android:clean    # то же с очисткой кэша Metro
```

После обновления Expo Go на эмуляторе перезапусти приложение (в Expo Go открой проект заново по QR или ссылке).
