<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:s="http://www.sitemaps.org/schemas/sitemap/0.9"
  exclude-result-prefixes="s">
  <xsl:output method="html" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="en">
      <head>
        <meta charset="utf-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <meta name="robots" content="noindex"/>
        <title>Sitemap</title>
        <style>
          :root { color-scheme: light dark; }
          body { margin: 0; padding: 2rem 1rem; font: 16px/1.5 system-ui, sans-serif; background: Canvas; color: CanvasText; }
          main { max-width: 64rem; margin: 0 auto; }
          h1 { margin: 0 0 0.25rem; font-size: 1.5rem; }
          p { margin: 0 0 1.5rem; color: GrayText; }
          table { width: 100%; border-collapse: collapse; }
          th, td { padding: 0.5rem 0.75rem; text-align: left; border-bottom: 1px solid GrayText; }
          th { font-weight: 600; }
          td.changed { white-space: nowrap; color: GrayText; }
          a { color: LinkText; overflow-wrap: anywhere; }
        </style>
      </head>
      <body>
        <main>
          <h1>Sitemap</h1>
          <p>
            <xsl:value-of select="count(s:urlset/s:url | s:sitemapindex/s:sitemap)"/>
            <xsl:text> addresses</xsl:text>
          </p>
          <table>
            <thead>
              <tr><th>Page address</th><th>Last changed</th></tr>
            </thead>
            <tbody>
              <xsl:for-each select="s:urlset/s:url | s:sitemapindex/s:sitemap">
                <tr>
                  <td><a href="{s:loc}"><xsl:value-of select="s:loc"/></a></td>
                  <td class="changed"><xsl:value-of select="s:lastmod"/></td>
                </tr>
              </xsl:for-each>
            </tbody>
          </table>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
