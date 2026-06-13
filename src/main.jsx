import React from "react"
import ReactDOM from "react-dom/client"
import App from "./App.jsx"
import "./index.css"

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "2rem", color: "#ef4444", backgroundColor: "#09090b", minHeight: "100vh", fontFamily: "sans-serif" }}>
          <h1 style={{ fontSize: "1.5rem", fontWeight: "bold", marginBottom: "1rem" }}>⚡ React Render Crash caught:</h1>
          <pre style={{ backgroundColor: "#18181b", padding: "1rem", borderRadius: "0.5rem", overflowX: "auto", color: "#f4f4f5", whiteSpace: "pre-wrap" }}>
            {this.state.error?.toString()}
          </pre>
          <pre style={{ backgroundColor: "#18181b", padding: "1rem", borderRadius: "0.5rem", overflowX: "auto", marginTop: "1rem", color: "#a1a1aa", fontSize: "0.8rem", whiteSpace: "pre-wrap" }}>
            {this.state.error?.stack}
          </pre>
          <button 
            onClick={() => {
              sessionStorage.clear()
              window.location.href = "/"
            }} 
            style={{ marginTop: "1rem", padding: "0.5rem 1rem", backgroundColor: "#27272a", color: "#f4f4f5", border: "none", borderRadius: "0.25rem", cursor: "pointer" }}
          >
            Reset Session & Reload
          </button>
        </div>
      )
    }

    return this.props.children
  }
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)
