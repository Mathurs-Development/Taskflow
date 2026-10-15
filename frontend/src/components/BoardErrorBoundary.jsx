import { Component } from 'react'
import { Link } from 'react-router-dom'

export default class BoardErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="page-shell">
          <section className="panel board-error" role="alert">
            <h1>We couldn’t display this board.</h1>
            <p>Try opening the project again.</p>
            <Link className="button button--primary" to="/projects">Back to projects</Link>
          </section>
        </main>
      )
    }
    return this.props.children
  }
}
