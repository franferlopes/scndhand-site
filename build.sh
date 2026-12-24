#!/bin/sh
# Copies the public site into dist/ (what Cloudflare Pages serves). Source files such as
# functions/, schema.sql and tools/ stay out of the public site.
set -e
rm -rf dist && mkdir -p dist
cp -R index.html privacy.html index.md llms.txt llms-full.txt robots.txt sitemap.xml _headers assets dist/
cp ./*[0-9a-f].txt dist/ 2>/dev/null || true   # IndexNow key file
