/**
 * Contenus retirés du site (mise en demeure Staycation).
 * Filtre le catalogue marketplace, les cas d'usage, le mapping Stripe
 * et les crons, y compris si le Blob Vercel contient encore ces fiches.
 */

const MARKETPLACE_SLUGS = new Set([
  'produits-ecommerce-staycation-prix-experiences',
])

const SHEET_IDS = new Set([
  '1pMm_aWOszAfzmSAWpqKZsncH54P1n25CVnjiuebbr7c',
])

const CASE_STUDY_SLUGS = new Set([
  'scraping-staycation-extraction-des-donnees-d-hotels',
])

function haystack(...parts) {
  return parts
    .filter(Boolean)
    .map((part) => String(part).toLowerCase())
    .join(' ')
}

function isWithdrawnMarketplace({ slug, sheetId, name } = {}) {
  if (slug && MARKETPLACE_SLUGS.has(slug)) return true
  if (sheetId && SHEET_IDS.has(sheetId)) return true
  return haystack(slug, name, sheetId).includes('staycation')
}

function isWithdrawnCaseStudy(slug) {
  if (!slug) return false
  if (CASE_STUDY_SLUGS.has(slug)) return true
  return String(slug).toLowerCase().includes('staycation')
}

function withoutWithdrawnDatabases(databases) {
  if (!Array.isArray(databases)) return databases
  return databases.filter((db) => !isWithdrawnMarketplace(db))
}

function withoutWithdrawnCaseStudies(list) {
  if (!Array.isArray(list)) return list
  return list.filter((cs) => !isWithdrawnCaseStudy(cs?.slug))
}

function withoutWithdrawnPriceIds(mapping) {
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) return mapping
  const out = { ...mapping }
  for (const [slug, data] of Object.entries(out)) {
    if (isWithdrawnMarketplace({ slug, name: data?.name })) delete out[slug]
  }
  return out
}

module.exports = {
  MARKETPLACE_SLUGS,
  SHEET_IDS,
  CASE_STUDY_SLUGS,
  isWithdrawnMarketplace,
  isWithdrawnCaseStudy,
  withoutWithdrawnDatabases,
  withoutWithdrawnCaseStudies,
  withoutWithdrawnPriceIds,
}
