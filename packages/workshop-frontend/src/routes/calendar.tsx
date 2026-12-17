import { createFileRoute } from '@tanstack/react-router'
import LisbeyondRoutePage from '../components/LisbeyondRoutePage'

export const Route = createFileRoute('/calendar')({
  component: () => <LisbeyondRoutePage route="calendar" title="Calendar" />,
})
