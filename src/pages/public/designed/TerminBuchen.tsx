// Generated from the plan — the page „termin-buchen“: its workings are the hook, its look the design.
import { DesignedEntry } from '@/components/public/DesignedEntry';
import { ENTRY_DESIGNS } from '@/config/designs';
import { useTerminBuchenPage } from '@/lib/journey/pages/TerminBuchen';

export default function TerminBuchen() {
  return <DesignedEntry page={useTerminBuchenPage()} design={ENTRY_DESIGNS['termin-buchen']} />;
}
