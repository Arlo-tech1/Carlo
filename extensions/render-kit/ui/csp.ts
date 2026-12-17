// Load before the schemas are compiled. Keep this setting local to the review host.
import { z } from 'zod'
z.config({ jitless: true })
