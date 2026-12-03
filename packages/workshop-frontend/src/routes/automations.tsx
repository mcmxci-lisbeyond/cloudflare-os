import { createFileRoute } from '@tanstack/react-router'
import LisbeyondRoutePage from '../components/LisbeyondRoutePage'

export const Route = createFileRoute('/automations')({
  component: () => <LisbeyondRoutePage route="automations" title="Automations" />,
})
