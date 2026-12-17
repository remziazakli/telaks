# TELAKS

[Stüdyoyu aç](https://remziazakli.github.io/telaks/) · [Tek dosyalık sürümü indir](https://github.com/remziazakli/telaks/raw/refs/heads/main/index.html)

İngilizce ve Almanca konuşma provası için Türkçe arayüzlü suflör. İndirdiğin HTML dosyasını güncel Chrome veya Edge’de açabilirsin.

## Kullanım

1. **Yeni metin** ile metni yapıştır veya DOCX ya da UTF-8 TXT seç. Metnin dilini belirt. Dil düğmeleri her dildeki son metne döner. Uygulama çeviri yapmaz.
2. **İkisi** görünümünde metni ve Türkçe okunuşu birlikte gör. Bir kelimeye dokunarak yalnızca o kelimeyi değiştir. Çerçevedeki kelimeleri bir arada oku. Eğik çizgi kısa durak, çift çizgi bölüm sonu önerisidir. Ayarlardan vurgu işaretlerini açabilirsin.
3. **Dinle** ile örnek sesi oynat. Ortadaki oynat düğmesi suflörü ilerletir. Ok tuşları bölüm değiştirir. F tam ekranı açar. Esc stüdyoya döner.
4. **Kaydet** ile seçili bölümden başlayarak kamera ve mikrofonu kaydet. Okuma metni videoda görünmez. Oynatmayı duraklatırken kamera kaydı sürer. Metin bitince **Durdur** düğmesine bas. Videoyu izle ve indir. Tarayıcıya göre MP4 veya WebM oluşur.

## Ses ve gizlilik

Yazılı okunuşta İngilizce için Britanya RP, Almanca için standart Almanya Almancası kullanılır. Türkçe harfler, otomatik gruplar ve duraklar birer yaklaşımdır. Özel adlarda, sayılarda ve bağlama bağlı okunuşlarda hata olabilir. Seslendirme cihazdaki yerel en-GB veya de-DE sesiyle, bu ses bulunamazsa yerleşik eSpeak NG ile yapılır.

Uygulama metinleri ve videoları sunucuya yüklemez. Metinler ve ayarlar localStorage, videolar IndexedDB içinde tutulur. Site verilerini silersen kayıtlar silinebilir. Önemli videoları indir. İndirilen sürüm ile web sürümü arasında otomatik eşitleme yoktur.

**Sesli prova** isteğe bağlıdır. Tarayıcının konuşma tanıma hizmeti internet gerektirebilir ve ses gönderebilir. Sonuç duyulan kelimelerin metinle sıra içinde eşleşmesidir. Sesin doğruluğunu veya aksanı ölçmez.

## Kaynaktan oluşturma

Python 3.12 veya üzeriyle proje kökünden aşağıdaki komutları çalıştır. İlk komut paketteki SHA-512 değerlerini kullanarak bağımlılıkları doğrular. Çıktı src/public/index.html dosyasıdır.

```sh
cd src
python setup.py
python build.py
```

## Testler

Node.js, Playwright, Windows'ta Chrome ve Edge gerekir. Komutlar src klasöründe çalışır. Testler ayrı tarayıcı profilleri ve sanal görüntü ve ses cihazları kullanır. Gerçek kamera veya mikrofon açılmaz.

```sh
npm install --no-save playwright
node test/run.cjs
node test/shots.cjs
```

Testler iki dilde okunuş, 320–1440 piksel yerleşim, kelime değiştirme, oynatma, gruplama, kalıcılık, DOCX ve TXT, izin reddi, kayıt, indirme ve silme akışlarını denetler. Telefon yerleşimi masaüstü tarayıcısında sınanır. Gerçek cihaz, ses tanıma servisi ve aksan kalitesi test kapsamı dışındadır.

## Bileşenler

TELAKS kaynak kodu GPL-3.0 kapsamında sunulur. Lisans dosyası ve uygulamadaki Hakkında bölümünde ilgili metinler bulunur.

- [Echogarden eSpeak NG Emscripten 0.3.5](https://github.com/echogarden-project/espeak-ng-emscripten/tree/ea36b43595facf07f1c5dc487b9f0de3340c1b5e) ve [eSpeak NG C/C++ kaynağı](https://github.com/echogarden-project/espeak-ng/tree/fork) · GPL-3.0. Derleme betiği yalnızca gerekli dil ve ses verilerini alır ve modülü tek HTML içinde kullanılacak biçime getirir. [Emscripten kaynakları](https://github.com/echogarden-project/espeak-ng/tree/3f878e7ab06d32784412849d83ba58176d7d463a/emscripten).
- [Manrope](https://github.com/sharanda/manrope) · SIL OFL, [Lucide](https://lucide.dev/) · ISC, [fflate](https://github.com/101arrowz/fflate) · MIT.

