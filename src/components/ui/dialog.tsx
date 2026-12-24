import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import type * as React from 'react'
import { Button } from './button'

function Dialog({
  open,
  onOpenChange,
  title,
  description,
  trigger,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  trigger: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      <AnimatePresence>
        {open && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-bg/90 p-2">
                <DialogPrimitive.Content asChild forceMount>
                  <motion.div initial={{ y: 8 }} animate={{ y: 0 }} exit={{ y: 8 }} className="relative w-full max-w-[640px] border border-edge bg-bg">
                    <header className="flex items-start justify-between gap-2 border-b border-line p-3">
                      <div>
                        <DialogPrimitive.Title className="text-xl">{title}</DialogPrimitive.Title>
                        <DialogPrimitive.Description className="mt-1 text-muted">{description}</DialogPrimitive.Description>
                      </div>
                      <DialogPrimitive.Close asChild>
                        <Button size="icon" aria-label="chiudi">
                          <X aria-hidden />
                        </Button>
                      </DialogPrimitive.Close>
                    </header>
                    {children}
                  </motion.div>
                </DialogPrimitive.Content>
              </motion.div>
            </DialogPrimitive.Overlay>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  )
}

export { Dialog }
