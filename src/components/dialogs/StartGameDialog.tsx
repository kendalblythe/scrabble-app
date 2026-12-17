import {
  Button,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
  Radio,
  RadioGroup,
} from 'react-aria-components';
import { isPlayerCount, PLAYER_COUNTS, type PlayerCount } from '../../game';

type StartGameDialogProps = {
  open: boolean;
  playerCount: PlayerCount;
  onPlayerCountChange: (count: PlayerCount) => void;
  onStart: () => void;
};

export default function StartGameDialog({
  open,
  playerCount,
  onPlayerCountChange,
  onStart,
}: StartGameDialogProps) {
  return (
    <ModalOverlay
      className="fixed inset-0 z-10 grid place-items-center bg-black/35 p-3 backdrop-blur-[2px]"
      isDismissable={false}
      isOpen={open}
    >
      <Modal className="w-full max-w-sm">
        <Dialog className="rounded-2xl border border-[#d9d3c4] bg-[#fffefa] p-6 shadow-[0_20px_46px_rgba(47,47,47,0.2)]">
          <Heading className="text-2xl font-semibold text-[#765050]" slot="title">
            Start a game
          </Heading>
          <p className="mt-2 text-sm text-[#665b5b]">How many players?</p>
          <RadioGroup
            aria-label="Number of players"
            className="mt-4 grid gap-2"
            value={String(playerCount)}
            onChange={(value) => {
              const count = Number(value);
              if (isPlayerCount(count)) onPlayerCountChange(count);
            }}
          >
            {PLAYER_COUNTS.map((count) => (
              <Radio
                className="group flex cursor-pointer items-center gap-3 rounded-xl border border-[#d9d3c4] p-3 text-[#765050] outline-none transition data-selected:border-[#765050] data-selected:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050]"
                key={count}
                value={String(count)}
              >
                <span className="grid size-5 place-items-center rounded-full border border-[#ab9999] group-data-selected:border-[#765050]">
                  <span className="size-2.5 rounded-full bg-[#765050] opacity-0 group-data-selected:opacity-100" />
                </span>
                {count} players
              </Radio>
            ))}
          </RadioGroup>
          <Button
            className="mt-5 w-full cursor-pointer rounded-xl bg-[#765050] px-4 py-3 font-semibold text-white outline-none transition hover:bg-[#624141] focus-visible:ring-2 focus-visible:ring-[#765050] focus-visible:ring-offset-2"
            onPress={onStart}
          >
            Start game
          </Button>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
