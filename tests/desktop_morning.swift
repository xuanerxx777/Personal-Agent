import Foundation

@main
struct CheckMorningSchedule {
    static func main() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Asia/Shanghai")!
        let date = ISO8601DateFormatter()
        let today = date.date(from: "2027-01-01T09:00:00+08:00")!
        let later = today.addingTimeInterval(7200)
        let yesterday = today.addingTimeInterval(-86400)

        precondition(!MorningSchedule.due(today.addingTimeInterval(-1), last: nil, calendar: calendar))
        precondition(MorningSchedule.due(today, last: nil, calendar: calendar))
        precondition(MorningSchedule.due(later, last: yesterday, calendar: calendar))
        precondition(!MorningSchedule.due(later, last: today, calendar: calendar))
        precondition(MorningSchedule.next(later, calendar: calendar) == today.addingTimeInterval(86400))
        precondition(MorningSchedule.next(today, calendar: calendar) == today.addingTimeInterval(86400))

        calendar.timeZone = TimeZone(identifier: "America/Los_Angeles")!
        let beforeDST = date.date(from: "2027-03-13T10:00:00-08:00")!
        let afterDST = date.date(from: "2027-03-14T09:00:00-07:00")!
        precondition(MorningSchedule.next(beforeDST, calendar: calendar) == afterDST)
        print("Morning schedule passed, including wake, same-day deduplication and clock change")
    }
}
