import type { ReactNode } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

interface ChatBottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  mobileOnly?: boolean;
  onCloseAutoFocus?: (event: Event) => void;
}

export function ChatBottomSheet({ open, onOpenChange, title, description, children, className, mobileOnly = true, onCloseAutoFocus }: ChatBottomSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        onCloseAutoFocus={onCloseAutoFocus}
        className={cn(
          'chat-keyboard-sheet z-[80] max-h-[82dvh] overflow-y-auto rounded-t-2xl border-border/60 bg-background px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-5 shadow-2xl',
          mobileOnly && 'md:hidden',
          'data-[state=open]:duration-200 data-[state=closed]:duration-150 motion-reduce:duration-0 motion-reduce:animate-none motion-reduce:transition-none',
          className,
        )}
      >
        <SheetHeader className="min-h-9 pl-1 pr-12 pb-2 text-left">
          <SheetTitle className="text-base">{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : <SheetDescription className="sr-only">{title}</SheetDescription>}
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}
