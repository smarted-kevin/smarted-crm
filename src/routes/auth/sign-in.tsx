import { createFileRoute } from '@tanstack/react-router'
import { SignIn } from '@clerk/tanstack-react-start'

export const Route = createFileRoute('/auth/sign-in')({
  component: SignInPage,
})

function SignInPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <div className="w-full max-w-md p-8">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white tracking-tight">
            SmartEd CRM
          </h1>
          <p className="text-slate-400 mt-2">
            Sign in to manage your contacts and leads
          </p>
        </div>
        <SignIn
          routing="path"
          path="/auth/sign-in"
          signUpUrl="/auth/sign-up" 
        />
      </div>
    </div>
  )
}
