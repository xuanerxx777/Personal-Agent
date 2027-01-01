import Foundation

enum MorningSchedule {
    static func due(_ now: Date, last: Date?, calendar: Calendar = .current) -> Bool {
        let today = calendar.startOfDay(for: now)
        let target = calendar.date(bySettingHour: 9, minute: 0, second: 0, of: today)!
        guard now >= target else { return false }
        guard let last else { return true }
        return last < target || last > now
    }

    static func next(_ now: Date, calendar: Calendar = .current) -> Date {
        calendar.nextDate(after: now, matching: DateComponents(hour: 9, minute: 0, second: 0),
                          matchingPolicy: .nextTime)!
    }
}
