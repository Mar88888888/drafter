import { INVALID_NICKNAME, NicknameForm, postNickname } from './NicknameForm.tsx';
import { Welcome } from './Welcome.tsx';
import { saveToken } from './token.ts';

interface Props {
  roomId: string;
  onJoined: () => void;
  onRefused: (reason: 'full' | 'gone') => void;
}

export function JoinRoom({ roomId, onJoined, onRefused }: Props) {
  async function join(nickname: string) {
    const response = await postNickname(`/api/rooms/${roomId}/players`, nickname);
    if (response.status === 400) return INVALID_NICKNAME;
    if (response.status === 409) return onRefused('full');
    if (response.status === 404) return onRefused('gone');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { token } = (await response.json()) as { token: string };
    saveToken(roomId, token);
    onJoined();
  }

  return (
    <Welcome title="Your friend is waiting for you.">
      <NicknameForm
        button="Join room"
        onSubmit={join}
        failure="You could not join the room. Try again."
      />
    </Welcome>
  );
}
