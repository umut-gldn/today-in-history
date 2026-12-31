# 📅 Tarihte Bugün

> Günün tarihinde yaşanan önemli olayları, doğumları ve vefatları gösteren modern web uygulaması.

## 🚀 [Canlı Demo'yu Görüntüle](https://today-in-history-five.vercel.app/)

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

## ✨ Özellikler

- 📅 Duvar takvimi tasarımı, telefona uyumlu (pazar ve resmî tatiller kırmızı)
- ⏪ Gün gün gezme ve istenen tarihe gitme (`/10-kasim`, `/19-mayis?yil=1998`)
- 🎉 Yuvarlak yıl dönümleri (10, 25, 50, 100 yıl)
- 📌 Önemli günlerde sabit öne çıkan olay (`shared/view.js` içinde `HIGHLIGHTS`)
- 🖼️ Kayıt detayında fotoğraf, özet ve Vikipedi bağlantıları
- 🔎 Türe göre süzme (olay, doğum, ölüm)
- 🌓 Gece görünümü
- 🤖 Her günün kendi adresi, başlığı ve açıklaması var; kayıtlar sayfanın içinde hazır gelir, JavaScript çalıştırmayan botlar da okur
- 💾 Sonuçlar CDN'de, son açılan 15 gün tarayıcıda saklanır; komşu günler önden yüklenir
- ⚡ Sıfır bağımlılık - Vanilla JavaScript ve birkaç küçük Vercel Function

## 🚀 Hızlı Başlangıç

```bash
# Repoyu klonla
git clone https://github.com/umut-gldn/today-in-history.git

# Proje klasörüne gir
cd today-in-history

# Siteyi ve API'yi birlikte çalıştır (Vercel hesabı ister)
npx vercel dev
```

## 📁 Proje Yapısı

```
today-in-history/
├── style.css       # Tüm stiller (gündüz/gece)
├── app.js          # JavaScript uygulama mantığı
├── shared/         # Tarayıcının ve sunucunun ortak kullandığı takvim ve HTML şablonları
├── api/            # Sayfayı, kayıtları ve site haritasını hazırlayan, her gece önbelleği dolduran Vercel Function'lar
├── images/         # Site ikonu ve paylaşım kartı
├── fonts/          # Yazı tipleri ve lisansları
├── robots.txt      # Arama motorlarına site haritasının yeri
├── vercel.json     # Vercel deployment config
├── .gitignore      # Git ignore kuralları
└── Readme.md       # Dokümantasyon
```

## 🛠️ Teknolojiler

- **HTML5** - Semantik yapı
- **CSS3** - Grid, CSS Variables, animasyon
- **JavaScript ES6+** - Fetch API, LocalStorage, History API, async/await

## 📖 Veri Kaynakları

Sayfayı `api/page.mjs` kayıtlarıyla birlikte gönderir. Gün değişince tarayıcı yalnızca `GET /api/events/{ay}-{gün}` adresine istek atar. Function veriyi aşağıdaki kaynaklardan alır, gereken alanları ayıklar ve yanıtı Vercel CDN'inde saklatır. Her gece çalışan `/api/warm` bütün sayfaları önceden hazırlar; yalnızca Vercel'in zamanlanmış görevi çağırabilir, bunun için projede `CRON_SECRET` ortam değişkeni tanımlı olmalıdır.

| Kaynak | Ne zaman | CDN'de |
| --- | --- | --- |
| [Vikipedi](https://tr.wikipedia.org/api/rest_v1/) `feed/onthisday/all/{ay}/{gün}` | Her gün için ana kaynak | 1 hafta taze; sonra 30 gün boyunca eskisi verilirken arkada yenilenir |
| [Zumbo](https://api.zumbo.net/tarihtebugun/) | Vikipedi yanıt vermezse, yalnızca bugün için | 10 dakika |

## 📄 Lisans

MIT License - Detaylar için [LICENSE](LICENSE) dosyasına bakın.

## 🙏 Teşekkürler

- [Vikipedi](https://tr.wikipedia.org/) - Veri sağlayıcı (CC BY-SA)
- [Zumbo API](https://api.zumbo.net/) - Yedek veri sağlayıcı
- [Sofia Sans](https://fonts.google.com/specimen/Sofia+Sans) - Yazı tipi (OFL)

---
