/**
 * GET /sitemap.xml
 *
 * Lists the page of every day for search engines
 */
import { Calendar, SITE_URL } from "../shared/calendar.js";

export default function handler(request, response) {
  const slugs = Calendar.getAllDays().map((date) => Calendar.getSlug(date));
  const urls = ["", ...slugs].map(
    (slug) => `  <url><loc>${SITE_URL}/${slug}</loc></url>`,
  );

  response.setHeader("Content-Type", "application/xml; charset=utf-8");
  response.setHeader("Vercel-CDN-Cache-Control", "max-age=86400");
  return response.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`);
}
