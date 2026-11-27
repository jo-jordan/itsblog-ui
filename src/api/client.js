import { currentLocale, t } from '../i18n'

// Talks to the Worker API. The custom header proves the request came from
// our own pages (the Worker rejects admin writes without it); Accept-Language
// tells the Worker which language to write its error messages in.
export async function request(path, { method = 'GET', body, form } = {}) {
  const headers = { 'X-Requested-With': 'itsblog', 'Accept-Language': currentLocale() }
  let payload
  if (form) {
    payload = form
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  let response
  try {
    response = await fetch(`/api${path}`, { method, headers, body: payload, credentials: 'same-origin' })
  } catch (e) {
    throw new Error(t('api.offline'))
  }
  if (response.status === 204) {
    return null
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error((data && data.error) || t('api.failed', { status: response.status }))
  }
  return data
}

export const footprints = {
  list: () => request('/places'),
  get: id => request(`/places/${id}`),
  create: place => request('/admin/places', { method: 'POST', body: place }),
  update: (id, place) => request(`/admin/places/${id}`, { method: 'PUT', body: place }),
  remove: id => request(`/admin/places/${id}`, { method: 'DELETE' }),
  addVisit: (placeId, visit) => request(`/admin/places/${placeId}/visits`, { method: 'POST', body: visit }),
  removeVisit: id => request(`/admin/visits/${id}`, { method: 'DELETE' }),
  addPhoto: (placeId, form) => request(`/admin/places/${placeId}/photos`, { method: 'POST', form }),
  updatePhoto: (id, photo) => request(`/admin/photos/${id}`, { method: 'PUT', body: photo }),
  removePhoto: id => request(`/admin/photos/${id}`, { method: 'DELETE' }),
  geocode: q => request(`/admin/geocode?q=${encodeURIComponent(q)}`),
  reverse: (lat, lng) => request(`/admin/reverse?lat=${lat}&lng=${lng}`)
}

export const news = {
  overview: () => request('/news'),
  day: day => request(`/news/days/${day}`),
  favorites: () => request('/news/favorites'),
  search: q => request(`/news/search?q=${encodeURIComponent(q)}`),
  refresh: () => request('/admin/news/refresh', { method: 'POST' }),
  favorite: (id, on) => request(`/admin/news/${id}/favorite`, { method: on ? 'PUT' : 'DELETE' })
}

export const session = {
  get: () => request('/session'),
  login: password => request('/session', { method: 'POST', body: { password }}),
  logout: () => request('/session', { method: 'DELETE' })
}
