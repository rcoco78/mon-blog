/**
 * Contenus retirés du site (mises en demeure Staycation, HelloWork Group).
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
  'scraping-hello-work-analyse-candidats',
  'scraping-hellowork-obtenir-des-offres-d-emploi-en-temps-reel',
  'scraping-hellowork-extraction-des-offres-d-emploi',
  'scraping-hellowork-suivi-competences',
  'scraping-hellowork-suivi-offres-emploi-localisees',
])

function haystack(...parts) {
  return parts
    .filter(Boolean)
    .map((part) => String(part).toLowerCase())
    .join(' ')
}

/** hello-work, hello work, HelloWork → hellowork */
function brandHaystack(...parts) {
  return haystack(...parts).replace(/[-_\s]+/g, '')
}

function matchesWithdrawnBrand(...parts) {
  const text = brandHaystack(...parts)
  return text.includes('staycation') || text.includes('hellowork')
}

function isWithdrawnMarketplace({ slug, sheetId, name } = {}) {
  if (slug && MARKETPLACE_SLUGS.has(slug)) return true
  if (sheetId && SHEET_IDS.has(sheetId)) return true
  return matchesWithdrawnBrand(slug, name, sheetId)
}

function isWithdrawnCaseStudy(slugOrItem) {
  if (!slugOrItem) return false
  if (typeof slugOrItem === 'string') {
    if (CASE_STUDY_SLUGS.has(slugOrItem)) return true
    return matchesWithdrawnBrand(slugOrItem)
  }
  const slug = slugOrItem.slug
  if (slug && CASE_STUDY_SLUGS.has(slug)) return true
  return matchesWithdrawnBrand(
    slug,
    slugOrItem.title,
    slugOrItem.name,
    slugOrItem.description
  )
}

function withoutWithdrawnDatabases(databases) {
  if (!Array.isArray(databases)) return databases
  return databases.filter((db) => !isWithdrawnMarketplace(db))
}

function withoutWithdrawnCaseStudies(list) {
  if (!Array.isArray(list)) return list
  return list.filter((cs) => !isWithdrawnCaseStudy(cs))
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
