/**
 * entries — the plan's ENTRY pages as data (public-page-design, shape `entry`), generated from
 * plan + structure (`orchestrator/entries.py`).
 *
 * A page where a visitor makes ONE entry — feedback on the linked event's active question, a
 * registration through a workshop's door, a plain guest book — is not hand-built: its hook
 * (`@/lib/journey/pages/<Page>`) runs `usePublicEntry` with this spec, and everything the entry
 * carries besides the typed fields is decided here, never by a surface.
 */
import type { EntrySpec } from '@/lib/journey';

/** slug → the page's entry pattern. Empty when the plan has no such page. */
export const ENTRIES: Record<string, EntrySpec> = {
  "termin-buchen": {
    "entity": "buchungen",
    "fields": [
      {
        "key": "vorname",
        "required": true
      },
      {
        "key": "nachname",
        "required": true
      },
      {
        "key": "geburtsdatum",
        "required": true
      },
      {
        "key": "telefon",
        "required": true
      },
      {
        "key": "email",
        "required": true
      },
      {
        "key": "hat_verordnung",
        "required": false
      },
      {
        "key": "verordnung_datei",
        "required": false,
        "when": {
          "field": "hat_verordnung",
          "values": [
            "true"
          ],
          "op": "in"
        }
      },
      {
        "key": "beschwerden",
        "required": true
      }
    ],
    "linkRef": null,
    "shownRef": "termin",
    "subject": {
      "entity": "freie_termine",
      "parentRef": null,
      "mode": "all",
      "conditions": [
        {
          "field": "status",
          "value": "frei"
        }
      ],
      "maxRecords": null,
      "title": "termin_beginn",
      "body": [
        "therapeutin",
        "dauer",
        "behandlungsart"
      ],
      "scopedByDoor": false
    },
    "keyField": null,
    "deviceFields": [],
    "entries": null,
    "reads": {
      "freie_termine": [
        "status"
      ],
      "buchungen": [
        "buchungsstatus"
      ]
    },
    "systemFields": [],
    "multiRef": null,
    "parent": null,
    "children": null,
    "booking": null,
    "slot": {
      "field": "termin",
      "statusField": "buchungsstatus",
      "freeKeys": [
        "abgesagt"
      ]
    },
    "previews": [],
    "overview": null,
    "capacity": null
  }
};
