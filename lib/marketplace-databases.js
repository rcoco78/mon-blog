/**
 * Système de gestion des bases de données marketplace
 * Les données sont stockées dans un fichier JSON local ET synchronisées vers Blob Storage
 * Générées dynamiquement à partir des Google Sheets dans le Drive
 * 
 * NOTE: Ce fichier ne doit être utilisé QUE côté serveur (getStaticProps, getStaticPaths, API routes)
 */

import path from 'path'
import fs from 'fs'
import { withoutWithdrawnDatabases } from './withdrawn-content'

const DATABASES_FILE = path.join(process.cwd(), 'data', 'marketplace-databases.json')

const BLOB_FILENAME = 'marketplace-databases.json'
let cachedDatabases = null

/** Catégories fausses dans le catalogue (slug hérité d'un modèle finance). */
const CATEGORY_BY_SLUG = {
  'planity-conseil-gestion-patrimoine-base-donnees': 'Beauté & Bien-être',
  'logement-atypique-masterfiles-conseil-gestion-patrimoine-bas': 'Immobilier',
}

function withCatalogCategories(databases) {
  if (!Array.isArray(databases)) return databases
  return databases.map((db) => {
    const category = CATEGORY_BY_SLUG[db?.slug]
    if (!category || db.category === category) return db
    return { ...db, category }
  })
}

function finalizeDatabases(databases) {
  return withoutWithdrawnDatabases(withCatalogCategories(databases))
}

// Structure d'une base de données enrichie
/**
 * @typedef {Object} MarketplaceDatabase
 * @property {string} sheetId - ID du Google Sheet
 * @property {string} name - Nom de la base de données
 * @property {string} slug - Slug pour l'URL
 * @property {string} description - Description enrichie (générée par GPT)
 * @property {string} category - Catégorie (Finance, Artisanat, etc.)
 * @property {number} price - Prix en euros
 * @property {boolean} isPaid - Si payant ou gratuit
 * @property {number} rowCount - Nombre de lignes
 * @property {string[]} headers - Colonnes disponibles
 * @property {string} sheetUrl - URL du Google Sheet
 * @property {Object} enrichedData - Données enrichies par GPT
 * @property {string} enrichedData.companyInfo - Infos sur l'entreprise (si applicable)
 * @property {string[]} enrichedData.useCases - Cas d'usage
 * @property {string[]} enrichedData.problem - Problèmes résolus
 * @property {string[]} enrichedData.solution - Solutions apportées
 * @property {string[]} enrichedData.keywords - Mots-clés SEO
 * @property {string} date - Date de création/mise à jour
 * @property {string} lastEnriched - Dernière fois enrichi
 */

// Charger toutes les bases de données (depuis Blob Storage avec fallback local)
export async function getAllDatabases() {
  // Fonction uniquement disponible côté serveur
  if (typeof window !== 'undefined') {
    return []
  }
  
  // En production Vercel, fs n'est pas disponible mais on peut quand même charger depuis Blob Storage
  // Ne pas retourner [] si fs n'est pas disponible, on peut toujours essayer Blob Storage
  
  // Ne pas utiliser le cache pour forcer le rechargement depuis Blob Storage
  // Le cache peut être obsolète si les données ont été mises à jour après le build
  // On recharge toujours depuis Blob Storage pour avoir les données les plus récentes
  
  // Essayer Blob Storage avec timeout pour éviter de bloquer trop longtemps
  // Vérifier si le token est disponible (en prod ou localhost avec token configuré)
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const { list } = await import('@vercel/blob')
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout Blob Storage')), 5000)
      )
      
      const blobPromise = (async () => {
        const blobs = await list({ prefix: BLOB_FILENAME })
        const existingBlob = blobs.blobs.find((blob) => blob.pathname === BLOB_FILENAME)

        if (existingBlob) {
          const response = await fetch(existingBlob.url, { next: { revalidate: 300 } })

          if (response.ok) {
            const data = await response.json()
            if (data.databases && Array.isArray(data.databases)) {
              if (data.databases.length > 0) {
                cachedDatabases = finalizeDatabases(data.databases)
                return cachedDatabases
              } else {
                // Blob Storage est vide, faire fallback vers fichier local
                throw new Error('Blob Storage vide')
              }
            }
            // Format ancien (tableau direct)
            if (Array.isArray(data)) {
              if (data.length > 0) {
                cachedDatabases = finalizeDatabases(data)
                return cachedDatabases
              } else {
                // Blob Storage est vide, faire fallback vers fichier local
                throw new Error('Blob Storage vide')
              }
            }
            // Format inconnu
            throw new Error('Format Blob Storage inconnu')
          }
        }
        throw new Error('Blob Storage vide ou invalide')
      })()
      
      const databases = await Promise.race([blobPromise, timeoutPromise])
      return finalizeDatabases(databases)
    } catch (error) {
      // Logger seulement les erreurs importantes (pas les timeouts silencieux)
      if (error.message !== 'Timeout Blob Storage' && error.message !== 'Blob Storage vide') {
        console.warn('⚠️ Erreur Blob Storage, fallback fichier local:', error.message)
      }
    }
  }

  // Fallback vers fichier local (uniquement en développement/localhost, pas en production)
  // En production sur Vercel, le système de fichiers est en lecture seule
  if (!process.env.VERCEL && fs && DATABASES_FILE) {
    try {
      if (fs.existsSync(DATABASES_FILE)) {
        const data = fs.readFileSync(DATABASES_FILE, 'utf8')
        const parsed = JSON.parse(data)
        // Si c'est un tableau directement, le retourner
        if (Array.isArray(parsed)) {
          cachedDatabases = finalizeDatabases(parsed)
          return cachedDatabases
        }
        // Si c'est un objet avec une propriété databases
        if (parsed.databases && Array.isArray(parsed.databases)) {
          cachedDatabases = finalizeDatabases(parsed.databases)
          return cachedDatabases
        }
      }
    } catch (error) {
      console.error('❌ Erreur chargement fichier local:', error.message)
    }
  } else if (process.env.VERCEL) {
    // En production, Blob Storage vide = pas de données disponibles
  }
  
  return []
}

// Version synchrone pour compatibilité (utilise le cache ou le fichier local)
export function getAllDatabasesSync() {
  if (typeof window !== 'undefined' || !fs || !DATABASES_FILE) {
    return []
  }
  
  // Utiliser le cache si disponible
  if (cachedDatabases) {
    return cachedDatabases
  }
  
  // Sinon, charger depuis le fichier local
  try {
    if (fs.existsSync(DATABASES_FILE)) {
      const data = fs.readFileSync(DATABASES_FILE, 'utf8')
      const parsed = JSON.parse(data)
      if (Array.isArray(parsed)) {
        cachedDatabases = finalizeDatabases(parsed)
        return cachedDatabases
      }
      if (parsed.databases && Array.isArray(parsed.databases)) {
        cachedDatabases = finalizeDatabases(parsed.databases)
        return cachedDatabases
      }
    }
    return []
  } catch (error) {
    console.error('Erreur lors du chargement des bases de données:', error)
    return []
  }
}

// Sauvegarder les bases de données
export function saveDatabases(databases) {
  // Fonction uniquement disponible côté serveur
  if (typeof window !== 'undefined' || !fs || !DATABASES_FILE) {
    return false
  }
  
  try {
    const dir = path.dirname(DATABASES_FILE)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    fs.writeFileSync(DATABASES_FILE, JSON.stringify(databases, null, 2), 'utf8')
    return true
  } catch (error) {
    console.error('Erreur lors de la sauvegarde des bases de données:', error)
    return false
  }
}

// Obtenir une base de données par slug
export async function getDatabaseBySlug(slug) {
  const databases = await getAllDatabases()
  return databases.find(db => db.slug === slug)
}

// Obtenir une base de données par sheetId
export async function getDatabaseBySheetId(sheetId) {
  const databases = await getAllDatabases()
  return databases.find(db => db.sheetId === sheetId)
}

// Ajouter ou mettre à jour une base de données
export function upsertDatabase(database) {
  const databases = getAllDatabasesSync()
  const existingIndex = databases.findIndex(db => db.sheetId === database.sheetId)
  
  if (existingIndex >= 0) {
    // Mettre à jour
    databases[existingIndex] = {
      ...databases[existingIndex],
      ...database,
      lastEnriched: new Date().toISOString()
    }
  } else {
    // Ajouter
    databases.push({
      ...database,
      date: new Date().toISOString().split('T')[0],
      lastEnriched: new Date().toISOString()
    })
  }
  
  // Invalider le cache
  cachedDatabases = null
  
  return saveDatabases(databases)
}

// Obtenir les bases de données par catégorie
export async function getDatabasesByCategory(category) {
  const databases = await getAllDatabases()
  return databases.filter(db => db.category === category)
}

// Obtenir les bases de données récentes
export async function getRecentDatabases(count = 5) {
  const databases = await getAllDatabases()
  return databases
    .sort((a, b) => {
      const dateA = new Date(a.date || 0)
      const dateB = new Date(b.date || 0)
      return dateB - dateA
    })
    .slice(0, count)
}

// Obtenir les bases de données proposées comme add-ons (addonSlugs)
export async function getAddonDatabases(slug) {
  const current = await getDatabaseBySlug(slug)
  if (!current?.addonSlugs?.length) return []

  const databases = await getAllDatabases()
  return databases.filter(db => current.addonSlugs.includes(db.slug))
}

// Obtenir les bases de données similaires (même catégorie)
export async function getRelatedDatabases(slug, count = 3) {
  const current = await getDatabaseBySlug(slug)
  if (!current) return []
  
  const databases = await getAllDatabases()
  return databases
    .filter(db => db.slug !== slug && db.category === current.category)
    .slice(0, count)
}

// Exporter pour compatibilité avec tools.js (version async pour charger depuis Blob Storage)
export async function getDatabasesAsTools() {
  const databases = await getAllDatabases()
  
  if (!databases || databases.length === 0) {
    return []
  }
  
  // Importer categoryToSlug pour construire les liens avec catégorie
  const { categoryToSlug } = await import('./marketplace-helpers')
  
  return databases.map(db => {
    // S'assurer que la catégorie existe et générer un slug valide
    const category = db.category || 'autres'
    const categorySlug = categoryToSlug(category) || 'autres'
    
    const shortDescription = db.shortDescription || ''
    const headers = Array.isArray(db.headers) ? db.headers : []
    const benefitFromHeaders = headers.length > 0
      ? `${headers.slice(0, 4).join(', ')}${headers.length > 4 ? '…' : ''} — prêts pour la prospection.`
      : ''

    return {
      slug: db.slug,
      name: db.name,
      description: db.description || shortDescription || '',
      shortDescription: shortDescription || benefitFromHeaders,
      benefit: shortDescription
        ? shortDescription.split(/(?<=[.!?])\s+/)[0]
        : benefitFromHeaders,
      category: category,
      type: 'database',
      iconSvg: 'search',
      link: `/marketplace/${categorySlug}/${db.slug}`,
      isPaid: !!db.isPaid,
      price: db.isPaid && db.price != null ? db.price : null,
      annualPrice: db.annualPrice != null ? db.annualPrice : null,
      rowCount: db.rowCount || 0,
      headers: headers || [],
      isNew: true,
      date: db.lastEnriched
        ? db.lastEnriched.split('T')[0]
        : (db.date || new Date().toISOString().split('T')[0]),
      lastEnriched: db.lastEnriched || null
    }
  })
}

