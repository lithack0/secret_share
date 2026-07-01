// Small fetch helper used by all SecretShare frontend components
export async function apiFetch(path, options = {}) {
  const isFormData = options.body instanceof FormData
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    ...options,
    headers: isFormData
      ? options.headers
      : { 'Content-Type': 'application/json', ...(options.headers || {}) },
  })
  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (!res.ok) {
    const err = new Error(data?.error || 'Something went wrong')
    err.status = res.status
    err.data = data
    throw err
  }
  return data
}
