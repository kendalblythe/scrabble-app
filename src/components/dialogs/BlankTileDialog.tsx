import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { BOARD_LETTERS, type BoardLetter } from '../../game';

type BlankTileDialogProps = {
  open: boolean;
  onAssign: (letter: BoardLetter) => void;
};

export default function BlankTileDialog({ open, onAssign }: BlankTileDialogProps) {
  return (
    <ModalOverlay
      className="fixed inset-0 z-20 grid place-items-center bg-black/35 p-3 backdrop-blur-[2px]"
      isDismissable={false}
      isOpen={open}
    >
      <Modal className="w-full max-w-sm">
        <Dialog className="rounded-2xl border border-[#d9d3c4] bg-[#fffefa] p-6 shadow-[0_20px_46px_rgba(47,47,47,0.2)]">
          <Heading className="text-xl font-semibold text-[#765050]" slot="title">
            Choose a letter for the blank
          </Heading>
          <p className="mt-2 text-sm text-[#665b5b]">
            A blank tile is worth zero points. You can change its letter until you play the turn.
          </p>
          <div className="mt-4 grid grid-cols-7 gap-1">
            {BOARD_LETTERS.map((letter) => (
              <Button
                aria-label={`Use blank as ${letter}`}
                className="rounded-lg border border-[#d9d3c4] py-2 font-semibold text-[#765050] outline-none hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050]"
                key={letter}
                onPress={() => onAssign(letter)}
              >
                {letter}
              </Button>
            ))}
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
