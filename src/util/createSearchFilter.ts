const SPECIAL_CHARS = /([^!@#$%^&*(),\\/?";:{}|[\]+<>\s-])+/g
const STRIP_EDGE_CHARS = /(^[.]+)|([.]+$)/

function tokenize(string: string): string[] {
  return (string.match(SPECIAL_CHARS) || [])
    .map((token) => token.replace(STRIP_EDGE_CHARS, ''))
    .filter(Boolean)
}

function toGroqParams(terms: string[]): Record<string, string> {
  const params: Record<string, string> = {}
  return terms.reduce((acc, term, i) => {
    acc[`t${i}`] = `*${term}*`
    return acc
  }, params)
}

function extractTermsFromQuery(query: string): string[] {
  const quotedQueries: string[] = []
  const unquotedQuery = query.replace(/("[^"]*")/g, (match) => {
    if (match.replaceAll('"', '').trim().split(/\s+/).length > 1) {
      quotedQueries.push(match.toLowerCase().trim())
      return ''
    }
    return match
  })
  const remainingTerms = tokenize(unquotedQuery.toLowerCase())
  return Array.from(new Set([...quotedQueries, ...remainingTerms]))
}

function createConstraints(terms: string[]) {
  const searchPaths = ['filename', 'handle', 'shopifyFileId']
  const constraints = terms.map((_term, i) =>
    searchPaths.map((joinedPath) => `${joinedPath} match $t${i}`)
  )

  return constraints.map((constraint) => `(${constraint.join(' || ')})`)
}

export function createSearchFilter(query: string) {
  const terms = extractTermsFromQuery(query)

  return {
    filter: createConstraints(terms),
    params: {
      ...toGroqParams(terms),
    },
  }
}
