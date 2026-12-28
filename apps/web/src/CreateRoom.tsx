import { INVALID_NICKNAME, NicknameForm, postNickname } from './NicknameForm.tsx';
import { saveToken } from './token.ts';

export function CreateRoom({ onCreated }: { onCreated: (roomId: string) => void }) {
  async function create(nickname: string) {
    const response = await postNickname('/api/rooms', nickname);
    if (response.status === 400) return INVALID_NICKNAME;
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { roomId, token } = (await response.json()) as { roomId: string; token: string };
    saveToken(roomId, token);
    onCreated(roomId);
  }

  return (
    <NicknameForm
      button="Create room"
      onSubmit={create}
      failure="The room could not be created. Try again."
    />
  );
}
