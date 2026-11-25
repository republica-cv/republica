import { MessagesSquare } from 'lucide-react-native';
import { ComingSoon } from '@/components/coming-soon';
import { PollsScreen } from '@/components/polls';
import { useFlag } from '@/lib/flags';

/** Ágora: por agora, as sondagens (2.6c, flag `polls`); debates e grupos chegam depois. */
export default function AgoraScreen() {
  const polls = useFlag('polls');
  return polls ? <PollsScreen /> : <ComingSoon icon={MessagesSquare} message="agora" />;
}
