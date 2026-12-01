import { UNIVERSITIES } from './universities.js';
export { UNIVERSITIES };

// Categories, sizes, conditions and report reasons.
// If you change ids here, update the CHECK constraints in supabase/schema.sql too.

export const CATEGORIES = [
  { id: 'clothing',    name: 'Clothing',
    sizes: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'One size'] },
  { id: 'shoes',       name: 'Shoes',
    sizes: ['UK 3', 'UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11', 'UK 12', 'UK 13'] },
  { id: 'electronics', name: 'Electronics' },
  { id: 'furniture',   name: 'Furniture' },
  { id: 'kitchen',     name: 'Kitchen & home' },
  { id: 'books',       name: 'Books & study' },
  { id: 'sports',      name: 'Sports & leisure' },
  { id: 'bikes',       name: 'Bikes & transport' },
  { id: 'other',       name: 'Other' },
];

export const CONDITIONS = {
  new: 'New with tags',
  like_new: 'Like new',
  good: 'Good',
  fair: 'Fair',
};

export const REPORT_REASONS = {
  prohibited: 'Prohibited or illegal item',
  offensive: 'Offensive or inappropriate',
  scam: 'Scam or misleading',
  duplicate: 'Duplicate listing',
  wrong_category: 'Wrong category',
  other: 'Other',
};

export const catById = (id) => CATEGORIES.find((c) => c.id === id);
export const catName = (id) => catById(id)?.name ?? id;
export const condName = (id) => CONDITIONS[id] ?? id;

// University helpers — an email matches a university if its domain equals
// one of the university's domains or is a subdomain of it (live.warwick.ac.uk → warwick.ac.uk).
export const uniById = (id) => UNIVERSITIES.find((u) => u.id === id);
export const uniName = (id) => uniById(id)?.name ?? '';
export function universityForEmail(email) {
  const d = String(email).trim().toLowerCase().split('@')[1];
  if (!d || !/^[^\s@]+@[^\s@]+$/.test(String(email).trim())) return null;
  let best = null, len = 0;
  for (const u of UNIVERSITIES) for (const dom of u.domains)
    if ((d === dom || d.endsWith('.' + dom)) && dom.length > len) { best = u; len = dom.length; }
  return best;
}
