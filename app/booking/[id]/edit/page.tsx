import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { canModify, getSession } from "@/lib/user-auth";
import Link from "next/link";
import { updateBookingAction } from "@/lib/actions";
import { MAX_DAYS_AHEAD, addDays, toBangkokParts, todayBangkok } from "@/lib/time";
import BookingForm from "../../../components/booking-form";

export const dynamic = "force-dynamic";

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const n = Number((await params).id);
  if (!Number.isInteger(n)) notFound();
  const b = await prisma.booking.findUnique({ where: { id: n } });
  if (!b || b.cancelledAt) notFound();
  if (!canModify(await getSession(), b)) {
    return (
      <div className="card mx-auto max-w-md space-y-3 p-8 text-center">
        <p className="font-semibold">แก้ไขได้เฉพาะการจองของกองตัวเอง</p>
        <Link href={`/booking/${b.id}`} className="btn-secondary">กลับไปดูรายละเอียด</Link>
      </div>
    );
  }
  const session = await getSession();
  // รวมห้องของการจองนี้ไว้เสมอ แม้ห้องถูกปิดใช้งานแล้ว ไม่งั้นช่องเลือกห้องจะเด้งไปห้องอื่นแล้วย้ายการจองโดยไม่รู้ตัว
  const rooms = await prisma.room.findMany({
    where: { OR: [{ active: true }, { id: b.roomId }] },
    orderBy: { id: "asc" },
  });
  const s = toBangkokParts(b.startsAt);
  const e = toBangkokParts(b.endsAt);
  const today = todayBangkok();

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">แก้ไขการจอง</h1>
      <BookingForm
        action={updateBookingAction}
        rooms={rooms}
        minDate={s.date < today ? s.date : today}
        maxDate={addDays(today, MAX_DAYS_AHEAD)}
        defaults={{
          id: b.id,
          roomId: b.roomId,
          date: s.date,
          start: s.time,
          end: e.time,
          bookerName: b.bookerName,
          dept: b.dept,
          divisionName: session?.role === "division" ? session.divisionName : b.divisionName,
          phone: b.phone,
          title: b.title,
        }}
        lockedDivision={session?.role === "division" ? session.divisionName : undefined}
        divisionOptions={
          session?.role === "admin" ? (await prisma.division.findMany({ orderBy: { name: "asc" }, select: { name: true } })).map((d) => d.name) : []
        }
        submitLabel="บันทึกการแก้ไข"
      />
    </div>
  );
}
