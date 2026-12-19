import { isRouteErrorResponse, useRouteError } from 'react-router-dom'

export function RouteErrorScreen() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unexpected error'

  return (
    <section role="alert" style={{ padding: 32 }}>
      <h1>Something went wrong</h1>
      <p>{message}</p>
    </section>
  )
}
