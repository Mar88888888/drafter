ALTER TABLE "slots" ADD COLUMN "swap_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "slots" ADD COLUMN "swap_cards" jsonb;