CREATE TABLE "slots" (
	"room_id" text NOT NULL,
	"seat" smallint NOT NULL,
	"slot" smallint NOT NULL,
	"offered" jsonb NOT NULL,
	"picked" smallint,
	CONSTRAINT "slots_room_id_seat_slot_pk" PRIMARY KEY("room_id","seat","slot")
);
--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;