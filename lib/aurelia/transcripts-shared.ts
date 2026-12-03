export const TRANSCRIPTS_MIGRATION_MESSAGE = 'Falta crear la tabla de minutas (scripts/aurelia-transcripciones.sql).'

export type AureliaTranscript = {
  id: string
  clientId: string
  title: string
  meetingDate: string | null
  docUrl: string | null
  link: 'automatico' | 'manual'
  uploadedBy: string | null
  createdAt: string
}

export type AureliaTranscriptsData =
  | { available: false; message: string }
  | { available: true; transcripts: AureliaTranscript[] }

export type UnmatchedMeeting = { docId: string; title: string; meetingDate: string | null; url: string | null }

export type AureliaTranscriptSync =
  | { status: 'ok'; created: number; unmatched: UnmatchedMeeting[] }
  | { status: 'needs_connection'; message: string }
  | { status: 'unavailable'; message: string }
