import { redirect } from 'next/navigation';

// `/studio` is the workbench's front door, not a destination of its own — it
// lands on the first section, exactly as `/admin` does.
export default function StudioIndex() {
  redirect('/studio/overview');
}
