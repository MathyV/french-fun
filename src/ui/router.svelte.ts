// The current route, kept in sync with the location hash. Navigation goes through plain `href` links or
// `navigate`; both change the hash, and the `hashchange` event updates the route.
import { href, parseRoute, type LinkRoute, type Route } from './route.ts'

class Router {
  #route: Route = $state(parseRoute(window.location.hash))

  constructor() {
    window.addEventListener('hashchange', () => {
      this.#route = parseRoute(window.location.hash)
      // A new screen starts at the top, also when the previous one was scrolled down.
      window.scrollTo(0, 0)
    })
  }

  get route(): Route {
    return this.#route
  }
}

export const router = new Router()

export function navigate(route: LinkRoute): void {
  window.location.hash = href(route)
}
