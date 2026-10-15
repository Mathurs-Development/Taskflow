export default function ErrorMessage({ error }) {
  if (!error) return null
  const messages = typeof error === 'string'
    ? [error]
    : Object.entries(error).flatMap(([field, value]) =>
        (Array.isArray(value) ? value : [value]).map((message) =>
          `${field === 'detail' ? '' : `${field}: `}${message}`,
        ),
      )

  return (
    <div className="form-error" role="alert">
      {messages.map((message, index) => <p key={`${message}-${index}`}>{message}</p>)}
    </div>
  )
}
